// "Reaching where you reached before": Piaget's A-not-B error as Smith, Thelen, Titzer & McLin (1999) explained it, in
// the dynamic field model of Thelen, Schöner, Scheier & Smith (2001) as revised by Dineva & Schöner (2018).

import { YOUNG, type Setting } from '../../../sim/analysis/anotb';
import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { CrowdFigure, DecisionFigure, InfantFigure, TaskFigure } from './figures';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Where is the toy?' },
  { id: 'reaching', title: 'Not about the toy' },
  { id: 'field', title: 'A field over reaching directions' },
  { id: 'infant', title: 'Six reaches to A, then B' },
  { id: 'older', title: 'Older infants hold on' },
  { id: 'errors', title: 'Mistakes that change the next reach' },
  { id: 'sandbox', title: 'Standing up, and your turn' },
  { id: 'changed', title: 'What changed?' },
];

const OLDER_START: Setting = { ...YOUNG };
const MIXED: Setting = { ...YOUNG, specStr: 'mixed' };

export function AnotbExplorable() {
  return (
    <Article id="anotb" sections={sections}>
      <Section id="hook" n={0} title="Where is the toy?">
        <p className="xp-lede">
          Why would an infant who has just watched a toy disappear under one lid reach for it under another? Hide a toy under
          lid A, push the box within reach, and an infant of eight to ten months lifts the lid and finds it. Do that six times.
          Then, while the infant watches, hide the toy under lid B, wait a few seconds, and push the box forward.
        </p>
        <TaskFigure />
        <Predict question="Where do most infants of this age reach on that first B trial?"
          options={[{ label: 'B, where they just saw the toy go' }, { label: 'A, where they found it before', correct: true }, { label: 'Neither: they lose interest' }]}>
          Back to A. Jean Piaget described this in his own son, who at nine and a half months watched a watch disappear under a
          second cover and turned back to search under the first. Piaget took it to mean that the infant did not yet fully
          understand objects as existing apart from his own actions on them. It has been one of the most studied findings in
          developmental psychology since, under the name the A-not-B error.
        </Predict>
      </Section>

      <Section id="reaching" n={1} title="Not about the toy">
        <p>
          Linda Smith, Esther Thelen, Robert Titzer and Dewey McLin (1999) proposed a different explanation: the reach back to
          A is made by the processes that take a hand to a place in visual space. Where to reach is coded relative to the
          body, earlier reaches leave a memory that biases the next one, and looking and reaching are tightly coupled. If
          that is right, the error should not need a hidden toy at all. Their experiments, with infants of eight to ten
          months, found that it didn’t.
        </p>
        <ul>
          <li>
            <b>No toy.</b> Nothing was hidden: the experimenter simply picked up a lid and waved it, and the infant reached for
            the lids. Infants reached back to A on the B trials as often as infants who had watched a toy being hidden.
          </li>
          <li>
            <b>No cue.</b> When the lids were set down without drawing attention to either, infants kept reaching to the side
            of their first reach. A lid waved on the other side could pull them over after one reach, but not after five.
          </li>
          <li>
            <b>A new posture.</b> Infants who were stood up between the A trials and the B trials mostly reached correctly:
            only 3 of their 20 reaches on the B trials went to A. Infants who stayed seated and were shown something distracting
            for the same time still reached back to A.
          </li>
        </ul>
        <p>
          Randall Beer (2000) chose this work as one of three examples of what a dynamical approach to cognition looks like,
          and listed more of the error’s sensitivity to context: it fades when the two lids look different, when there is no
          delay, when the hidden object is very interesting, when the posture changes, and when infants only have to look at
          the right lid rather than reach for it. Any account of the error has to explain all of these.
        </p>
      </Section>

      <Section id="field" n={2} title="A field over reaching directions">
        <p>
          Thelen, Gregor Schöner, Christian Scheier and Smith (2001) turned the proposal into a model, and Evelina Dineva and
          Schöner (2018) revised it; this page uses the revision. The model is an activation field over the directions an arm
          could reach in, like a row of <a href={hashFor('#/explore/ctrnn')}>CTRNN neurons</a>, one per direction. Each site
          leaks back to a resting level well below threshold. Sites above threshold excite their neighbors and inhibit every
          other site, so activation that crosses the threshold can hold itself up as a peak and push everything else down.
        </p>
        <p>
          Three kinds of input shape the field: the two lids, a lasting hill at each; the cue, a strong input at one lid while
          it is waved or the toy is hidden there; and a memory trace of where the arm has reached before. When the box is
          pushed within reach, the whole field gets a boost.
        </p>
        <WhenNear minHeight={320}><DecisionFigure /></WhenNear>
        <Predict question="Both lids give the same input and there is no memory trace. Switch the boost on: where does a peak form?"
          options={[{ label: 'At both lids' }, { label: 'At one lid, either one', correct: true }, { label: 'Nowhere' }]}>
          At one lid, and which one is down to small fluctuations in the input: the boost lifts both hills toward threshold,
          whichever crosses first starts to excite itself and to inhibit the other, and it wins. Click “Another fluctuation”
          a few times. With a memory trace at A of 0.5 or 1, A wins more often, but not always.
        </Predict>
        <p>
          In this model only a peak counts as a decision: it is what would steer the arm, and only where a peak forms does the
          memory trace grow. Without the boost the field stays below threshold, and there is no reach at all.
        </p>
        <Aside title="Why the decision has to be a peak">
          <p>
            In the 2001 model the field usually decayed below threshold by the end of the delay, and the reach was read off as
            the direction of its highest activation at that moment. Dineva and Schöner argued that this put the decision
            outside the dynamics: nothing in the field became the reach, and the memory trace was left by the cue, not by
            where the infant actually reached. Their revision adds the boost when the box comes within reach, so that a peak
            forms and is the reach, and the trace follows the peaks. That also lets the model fail to reach, as infants
            sometimes do.
          </p>
        </Aside>
      </Section>

      <Section id="infant" n={3} title="Six reaches to A, then B">
        <p>
          Here is the model of a young infant through the whole task: the field’s activation over time, the stronger the shade
          the higher, and, in its own panel, the memory trace. On each A trial, the cue at A leaves a hill that decays
          during the delay, the boost turns what is left into a peak at A, and the trace at A grows. On the B trials the cue
          is at B, but by the end of the delay its hill has sunk to about the level of the hill at A, which the trace holds
          up, and the peak forms at A.
        </p>
        <WhenNear minHeight={460}>
          <InfantFigure controls={['delay', 'cue']}
            goal={{
              text: 'Without making the infant older, get it to reach to A on every A trial and to B on both B trials.',
              hint: 'The cue’s hill at B decays during the delay. Shorten the delay, or make the cue stronger.',
              test: (r, st) => st.hRest === YOUNG.hRest && r === 'AAAAAABB',
            }}>
            One simulated infant of about eight months (resting level −12).
          </InfantFigure>
        </WhenNear>
        <p>
          The model makes the error because the field of a young infant cannot hold the cue’s activation through the delay,
          and what remains when the box arrives is mostly the memory of past reaches. No representation of where the toy is
          gets consulted, or misread. That is also why, in the model and in infants, the error goes away without a delay, or
          with a more striking cue.
        </p>
      </Section>

      <Section id="older" n={4} title="Older infants hold on">
        <p>
          Older infants make the error only after longer delays: a classic finding that Dineva and Schöner’s model also
          reproduces. Thelen and
          colleagues proposed that what develops is the field’s ability to sustain a peak on its own, as the excitation
          between its sites becomes stronger relative to their resting level, and modeled it simply by raising the resting
          level. At −9 the cue makes a peak at B that holds itself up through the delay, and the boost finds it there.
        </p>
        <WhenNear minHeight={260}>
          <CrowdFigure initial={OLDER_START} total={40} controls={['age', 'delay']}
            goal={{
              text: 'With a delay of at least 3 seconds, make the infants old enough that no more than 1 in 10 reach back to A on the first B trial.',
              hint: 'Raise the resting level toward −9.',
              test: (s, st) => st.delay >= 3 && s.persevere <= 0.1,
            }}>
            Forty simulated infants with the same field, each with its own fluctuations, in the standard task: training on
            the first A trials, a cue of strength 10, and the delay set here.
          </CrowdFigure>
        </WhenNear>
        <p>
          A single parameter of the field, how readily it sustains a peak, stands in for development. Beer (2000) noted that
          this predicts the error in older children too, if the cue is weak and brief, the scene ambiguous and the delay long.
        </p>
      </Section>

      <Section id="errors" n={5} title="Mistakes that change the next reach">
        <p>
          Infants sometimes reach to B on an A trial, before the toy has ever been hidden there. Dineva and Schöner pooled the
          raw data of 286 infants from several studies in Smith and Thelen’s labs to look at these spontaneous errors. They
          came on about a fifth of A trials. About half of the infants made none. An infant who had just made one was about
          twice as likely as average to make another. And the more an infant had reached to B on the A trials, the less likely
          it was to reach back to A on the B trials: infants with one to four such reaches reached about at chance, and those
          with five or six reached to B.
        </p>
        <p>
          Neither simple explanation fits. If each infant had a fixed bias to one side, errors would cluster in a few infants;
          if errors were independent coin flips, one would not make the next more likely. The field explains both: decisions
          are made by fluctuations near an instability, so they vary, and each decision, right or wrong, leaves its own
          trace, so it shapes the next one.
        </p>
        <Predict question="In the model, are infants who reached to B twice on the A trials more or less likely to reach back to A on the first B trial than infants who never did?"
          options={[{ label: 'More likely' }, { label: 'About the same' }, { label: 'Less likely', correct: true }]}>
          Less likely: their reaches to B left a trace at B, and the trace at A grew less. The bars show it once enough
          infants have been simulated.
        </Predict>
        <WhenNear minHeight={320}>
          <CrowdFigure initial={MIXED} total={150} controls={['training']} bars>
            A hundred and fifty simulated young infants, with cues of different strengths (1 to 11), as Dineva and Schöner
            simulated to match the variety of the experiments they pooled. Without training, the two lids are equally near from
            the first trial on.
          </CrowdFigure>
        </WhenNear>
        <p>
          The pooled infants made spontaneous errors on 19% of A trials with the usual training, in which lid A is nearer on the
          first trials, and on 39% without it. Dineva and Schöner’s model, run 3,300 times, reproduced these patterns roughly, not
          exactly, and so does this one; its numbers are in the figure’s readout.
        </p>
      </Section>

      <Section id="sandbox" n={6} title="Standing up, and your turn">
        <p>
          Smith and colleagues took the effect of standing up as evidence that the memory of past reaches is specific to the
          posture they were made in. The papers here do not model it; the figure offers a crude stand-in, which simply clears
          the memory trace before the B trials. Try it with a few infants: without the trace, the cue’s fading hill at B no
          longer competes with a hill at A that the trace holds up.
        </p>
        <WhenNear minHeight={460}>
          <InfantFigure controls={['age', 'delay', 'cue', 'training', 'standUp']}>
            One simulated infant, with everything you can change.
          </InfantFigure>
        </WhenNear>
      </Section>

      <Section id="changed" n={7} title="What changed?">
        <p>
          Piaget’s explanation put the error in what the infant knows: a concept of objects not yet complete. The dynamical
          account puts it in what the infant does: activation that has to be held up through a delay, a history of reaches, and
          a decision made when the box comes within reach. On this account, the knowledge is not separate from the behavior;
          Smith and colleagues called their paper “knowing in the context of acting”.
        </p>
        <p>
          Beer (2000) drew out what is typical of the dynamical approach here. The model is not read for what its states
          represent; it explains by the shape of a trajectory and the forces acting on it: inputs, the field’s own interaction,
          and its history. The context effects that troubled other accounts become changes in those forces: a different
          lid is a different input, a more interesting object plausibly a stronger one (this site’s reading), a shorter
          delay leaves less time to decay, and a new posture, if it resets the memory, removes
          the pull toward A. And development becomes a change in a parameter of the dynamics, not the arrival of a concept.
        </p>
        <p>
          The error also needs more than one timescale. The field decides within a trial. The memory trace is ten times
          slower and changes only during a reach, so it carries each reach over to the next trial. The resting level,
          standing in for development, is held fixed here because it would change only over months. A fast decision made
          on top of a slower history is enough to send the hand back to A.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Infants reach back to A even when no toy is hidden, so the A-not-B error is not only about objects.</li>
            <li>A field over reaching directions decides by forming a peak, which the boost of the box coming within reach sets off.</li>
            <li>A young infant’s field cannot hold the cue through the delay, and the memory trace of past reaches tips the decision to A.</li>
            <li>Shorter delays and stronger cues remove the error; a higher resting level, standing in for an older infant, sustains the cue’s peak.</li>
            <li>Decisions vary with fluctuations, and each leaves its own trace, so spontaneous errors make later perseveration less likely.</li>
          </ul>
        </div>
        <Sources ids={['smith1999', 'dineva2018', 'beer2000']} more={['thelen2001']}>
          <p>
            The experiments are described as Smith, Thelen, Titzer and McLin (1999) report them, and the pooled statistics of
            spontaneous errors as Dineva and Schöner (2018) report theirs. The model is Dineva and Schöner’s, with their
            parameters (their Table A1), simulated in the site’s own code with an Euler step of 50 ms rather than their 10 ms
            (the site’s tests check that the step makes no difference to the rates). Two readings are the site’s. Their
            appendix does not say how the noise term is scaled in the Euler step; taken inside the field’s time constant it is
            too weak to cause any spontaneous error, so here it is added to the activation directly, which gives about their
            rates. And the reach is read as the lid where activation is above threshold at the end of the trial. Standing up as
            clearing the memory trace is the site’s stand-in; neither paper models posture. Thelen, Schöner, Scheier and Smith
            (2001), the original field model, was not on hand and is described as Beer (2000) and Dineva and Schöner (2018)
            describe it. Piaget’s observation is told as Smith and colleagues quote it.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
