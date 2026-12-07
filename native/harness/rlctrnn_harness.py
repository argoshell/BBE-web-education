"""
Fixture harness for the RL-CTRNN port (src/sim/agents/rlctrnn): runs the ORIGINAL code of Yoder, Anderson, Wang &
Izquierdo (2022), github.com/jasonayoder/RL_CTRNN (MIT license; cloned into gitignored reference/rlctrnn), and writes
tests/fixtures/rlctrnn.json:

- numpy legacy random draws (the port reimplements numpy's MT19937 RandomState),
- the 10 s fitness of the evolved solutions, with and without transients,
- the perturb-and-recover experiment (jason/xp_perturb_and_recover.py) on the 2-neuron solution, traced step by step,
- learning from a random start with fluctuating weights and biases (jason/xp_discovery_from_scratch_rlctrnn.py).

  reference/.venv/Scripts/python native/harness/rlctrnn_harness.py
"""
import json, os, sys, types
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REPO = os.path.join(ROOT, 'reference', 'rlctrnn')
sys.path.insert(0, REPO)
# The repo imports matplotlib and jsons for plotting and saving only
for name in ['matplotlib', 'matplotlib.pyplot', 'jsons']:
    sys.modules[name] = types.ModuleType(name)
from jason.ctrnn import CTRNN                                   # noqa: E402
from jason.rl_ctrnn import RL_CTRNN                             # noqa: E402
from jason.simple_oscillator_task import SimpleOscillatorTask   # noqa: E402
from util.fitness_functions import fitness_maximize_output_change  # noqa: E402

SOL = os.path.join(REPO, 'data', 'evolved_solutions', 'mga_pop-20_gen-1000')


def load(nnsize, seed):
    nn = CTRNN(nnsize, weight_range=16, bias_range=16, tc_min=1, tc_max=1)
    nn.load_json(os.path.join(SOL, 'ALL', f'discovery_mga_best_nn{nnsize}_seed-{seed}.json'))
    return nn


def rng_fixture():
    out = {}
    np.random.seed(0)
    out['sample'] = np.random.random_sample(6).tolist()
    np.random.seed(7)
    out['uniform'] = np.random.uniform(-16, 16, size=(2, 3)).tolist()
    np.random.seed(3)
    out['normal'] = np.random.normal(6, scale=1, size=7).tolist()
    np.random.seed(4294967295)
    out['bigSeed'] = np.random.random_sample(3).tolist()
    return out


def fitness_fixture():
    rows = []
    for n in range(2, 11):
        for seed in [0, 1]:
            nn = load(n, seed)
            rows.append({'n': n, 'seed': seed, 'params': nn.get_normalized_parameters().tolist(),
                         'fit': fitness_maximize_output_change(nn),
                         'fitNoTransient': fitness_maximize_output_change(load(n, seed), init_duration=250, test_duration=50)})
    return rows


class Tracer(SimpleOscillatorTask):
    """SimpleOscillatorTask.simulate, recording every `every` steps (the loop body is copied from the original)."""

    def trace(self, nn, every):
        size, stepsize = nn.size, self.stepsize
        time = np.arange(0.0, self.duration, stepsize)
        self.running_average_performances = np.zeros(len(time))
        self.performances = np.zeros(len(time))
        self.outputs = np.zeros((len(time), size))
        self.step = 0
        nn.initializeState(np.zeros(size))
        rec = {'t': [], 'o': [], 'w': [], 'b': [], 'amp': [], 'bamp': [], 'reward': [], 'perf': [], 'avg': []}
        for t in time:
            if self.step == 0:
                self.outputs[-1] = nn.outputs
            nn.step(stepsize)
            reward = self.reward_func(nn)
            nn.update_weights_and_flux_amp_with_reward(reward)
            self.outputs[self.step] = nn.outputs
            self.running_average_performances[self.step] = self.running_average_performances[self.step - 1] * (1 - self.performance_update_rate) + self.performance_update_rate * self.performances[self.step]
            if self.step % every == 0:
                rec['t'].append(float(t)); rec['o'].append(nn.outputs.tolist()); rec['w'].append(nn.inner_weights.flatten().tolist())
                rec['b'].append(nn.biases.tolist()); rec['amp'].append(float(nn.flux_amp)); rec['bamp'].append(float(nn.bias_flux_amp))
                rec['reward'].append(float(reward)); rec['perf'].append(float(self.performances[self.step])); rec['avg'].append(float(self.running_average_performances[self.step]))
            self.step += 1
            if nn.flux_amp < self.convergence_epsilon and self.stop_at_convergence:
                break
        rec['steps'] = self.step
        rec['finalW'] = nn.inner_weights.flatten().tolist(); rec['finalB'] = nn.biases.tolist(); rec['finalAmp'] = float(nn.flux_amp)
        return rec


def perturb(seed, nnsize, sol_seed, jump_size):
    """run_perturb_experiment: perturb the evolved weights along a random direction (consumes the seeded RNG)."""
    np.random.seed(seed)
    best = load(nnsize, sol_seed)
    new = load(nnsize, sol_seed)
    v = np.random.uniform(low=-1, high=1, size=(nnsize, nnsize))
    noise = 2 * 2 * v / np.sqrt(np.sum(v ** 2))
    new.inner_weights = np.clip(new.inner_weights + noise * jump_size, -16, 16)
    return best, new


def recovery_fixture(seed, jump_size, duration, every, bias_flux=True, gaussian=True, update_rate=0.03, perf_bias=0.05):
    best, new = perturb(seed, 2, 0, jump_size)
    rl = RL_CTRNN(2, weight_range=16, bias_range=16, tc_min=1, tc_max=1, init_flux_amp=1, max_flux_amp=10,
                  flux_period_min=2, flux_period_max=10, flux_conv_rate=0.1, learn_rate=1.0, gaussian_mode=gaussian,
                  bias_init_flux_amp=1 if bias_flux else 0, bias_max_flux_amp=10 if bias_flux else 0,
                  bias_flux_period_min=2, bias_flux_period_max=10, bias_flux_conv_rate=0.1)
    rl.set_normalized_parameters(new.get_normalized_parameters())
    task = Tracer(duration, 0.01, True, convergence_epsilon=0.05, performance_update_rate=update_rate, performance_bias=perf_bias)
    rec = task.trace(rl, every)
    after = CTRNN(2, weight_range=16, bias_range=16, tc_min=1, tc_max=1)
    after.set_normalized_parameters(rl.get_normalized_parameters())
    rec.update({'seed': seed, 'jump': jump_size, 'duration': duration, 'every': every, 'biasFlux': bias_flux, 'gaussian': gaussian,
                'updateRate': update_rate, 'perfBias': perf_bias,
                'startW': new.inner_weights.flatten().tolist(), 'startFit': fitness_maximize_output_change(new),
                'origFit': fitness_maximize_output_change(best), 'finalFit': fitness_maximize_output_change(after)})
    return rec


def discovery_fixture(seed, nnsize, duration, every):
    """run_experiment of xp_discovery_from_scratch_rlctrnn (main_demo settings): random start, weights and biases fluctuate."""
    p = dict(init_flux_amp=1, max_flux_amp=32, flux_period_min=4, flux_period_max=8, flux_conv_rate=0.03, learn_rate=1.0)
    rl = RL_CTRNN(nnsize, weight_range=16, bias_range=16, tc_min=1, tc_max=1, gaussian_mode=False,
                  bias_init_flux_amp=p['init_flux_amp'], bias_max_flux_amp=p['max_flux_amp'], bias_flux_period_min=p['flux_period_min'],
                  bias_flux_period_max=p['flux_period_max'], bias_flux_conv_rate=p['flux_conv_rate'], **p)
    task = Tracer(duration, 0.01, False, convergence_epsilon=0.05, performance_update_rate=0.001, performance_bias=0.005)
    rl.randomize_parameters_with_seed(seed)
    start = {'w': rl.inner_weights.flatten().tolist(), 'b': rl.biases.tolist(), 'periods': rl.inner_flux_periods.flatten().tolist(), 'bperiods': rl.bias_inner_flux_periods.tolist()}
    rec = task.trace(rl, every)
    rec.update({'seed': seed, 'n': nnsize, 'duration': duration, 'every': every, 'start': start, **p})
    return rec


if __name__ == '__main__':
    out = {
        'source': 'github.com/jasonayoder/RL_CTRNN @ 5c56f33 (MIT)',
        'rng': rng_fixture(),
        'fitness': fitness_fixture(),
        # Short exact traces (compared step by step) and longer runs (compared on outcome)
        'recoverShort': recovery_fixture(0, 2.0, 10, 1),
        'recoverUniform': recovery_fixture(1, 1.5, 10, 1, gaussian=False),
        'recoverLong': recovery_fixture(0, 1.0, 500, 100),
        'discoverShort': discovery_fixture(0, 3, 10, 1),
    }
    path = os.path.join(ROOT, 'tests', 'fixtures', 'rlctrnn.json')
    with open(path, 'w') as f:
        json.dump(out, f)
    r = out['recoverLong']
    print('wrote', path, '| recoverLong steps', r['steps'], 'fit', r['startFit'], '->', r['finalFit'], '(orig', r['origFit'], ')')
