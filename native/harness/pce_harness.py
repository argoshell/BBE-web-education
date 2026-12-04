"""
Fixture harness for the perceptual crossing port (src/sim/agents/pce): runs the ORIGINAL toolkit code
(github.com/oist/ecsu-cnru-pce-simulation and ecsu-pyevolver 0.7.0, fetched into gitignored reference/) on
the published evolved agents and writes tests/fixtures/pce.json.

It uses the toolkit's Agent and Environment classes directly and reproduces Simulation.prepare_simulation,
prepare_trial, run_simulation and the DISTANCE performance, because simulation.py itself needs a Java VM for
information measures that this port doesn't use.

  reference/.venv/Scripts/python native/harness/pce_harness.py
"""
import json, os, sys
import numpy as np
from numpy.random import RandomState

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'reference', 'pce'))
sys.path.insert(0, os.path.join(ROOT, 'reference', 'pyevolver'))
from pce.agent import Agent                      # noqa: E402
from pce.environment import Environment          # noqa: E402
from pce.gen_structure import DEFAULT_GEN_STRUCTURE  # noqa: E402

PUB = os.path.join(ROOT, 'reference', 'pce', 'pub_data')
CASES = {
    'cs1_3n': ('CS1/pce_distance_min_1p_2a_3n_2o_self/seed_024', 3, True),
    'cs1_4n': ('CS1/pce_distance_min_1p_2a_4n_2o_self/seed_023', 4, True),
    'cs2_1n': ('CS2/pce_distance_min_2p_2a_1n_2o_noshuffle/seed_003', 1, False),
}
L, WIDTH, DELTA, STEPS, TRIALS = 300.0, 4.0, 75.0, 2000, 30


def run(genotypes, n, positions, objects, record_trials=(), steps=STEPS, every=10, no_shadow=False):
    agents = [Agent(genotype_structure=DEFAULT_GEN_STRUCTURE(n), brain_step_size=0.1) for _ in range(2)]
    phen = []
    for a, g in zip(agents, genotypes):
        d = {}
        a.genotype_to_phenotype(np.array(g), phenotype_dict=d)
        phen.append({k: np.asarray(v).tolist() for k, v in d.items()})
    perfs, records = [], {}
    for t in range(len(positions)):
        env = Environment(agents=agents, init_state=0.0, env_length=L, agent_width=WIDTH, no_shadow=no_shadow,
                          shadow_delta=DELTA, objects_facing_agents=True, agents_pos=np.array(positions[t], dtype=float),
                          agents_reverse_motors=[True, False], objs_pos=np.array(objects[t], dtype=float))
        pos = np.zeros((steps, 2))
        rec = {'pos': [], 'signal': [], 'states': [], 'motors': []}
        for s in range(steps):
            env.make_one_step(s)
            pos[s] = env.agents_prev_pos
            if t in record_trials and s % every == 0:
                rec['pos'].append(env.agents_prev_pos.tolist())
                rec['signal'].append(env.agents_signal.tolist())
                rec['states'].append([x.tolist() for x in env.agents_prev_neural_states])
                rec['motors'].append([a.motors.tolist() for a in agents])
        diff = np.abs(pos[:, 0] - pos[:, 1])
        delta = np.minimum(L - diff, diff)
        perfs.append(float(1 - np.mean(delta / (L / 2))))
        if t in record_trials:
            records[t] = rec
    return phen, perfs, records


def main():
    rs = RandomState(0)  # Simulation.prepare_simulation with sim_seed 0
    positions = rs.uniform(low=0, high=L, size=(TRIALS, 2)).tolist()
    objects = rs.uniform(low=0, high=L, size=(TRIALS, 2)).tolist()
    out = {'source': 'oist/ecsu-cnru-pce-simulation pub_data, run with the original Agent and Environment',
           'positions': positions, 'objects': objects, 'cases': {}}
    for key, (path, n, self_pair) in CASES.items():
        evo = json.load(open(os.path.join(PUB, path, 'evo_2000.json')))
        pop = evo['population']
        genotypes = [pop[0][0], pop[0][0]] if self_pair else [pop[0][0], pop[1][0]]
        phen, perfs, records = run(genotypes, n, positions, objects, record_trials=(0, 22))
        _, perfs_noshadow, _ = run(genotypes, n, positions, objects, no_shadow=True)
        out['cases'][key] = {'neurons': n, 'genotypes': genotypes, 'phenotypes': phen, 'performances': perfs,
                             'performance': min(perfs), 'perf_no_shadow': perfs_noshadow,
                             'records': {str(t): r for t, r in records.items()}}
        print(key, 'min perf', round(min(perfs), 4), 'evo file perf', evo.get('performances', [[None]])[0][0])
    with open(os.path.join(ROOT, 'tests', 'fixtures', 'pce.json'), 'w') as f:
        json.dump(out, f)


if __name__ == '__main__':
    main()
