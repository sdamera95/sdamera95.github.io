---
layout: page
title: Differentiable Ternary Logic Gate Networks
description: Three-valued Logic Gate Circuits that can answer Unknown
meta_description: "A guided account of polynomial surrogate training, recurrent ternary logic gate networks for temporal logic monitoring, differentiable ternary temporal logic, and ongoing work on solver-checked monitors for a quadruped."
importance: 1
listed: true
papers: "NeuS 2026 · CDC 2026 · arXiv 2610.04662 · arXiv 2612.22822"
idea: "We train circuits of three-valued logic gates by gradient descent, with nine parameters per neuron reaching all 19,683 ternary gates. A recurrent circuit of these gates monitors temporal logic online and answers unknown when the logic says it must."
collaborators:
  - { name: "Ryan Matheu", key: matheu }
  - { name: "Aniruddh G. Puranic", key: puranic }
  - { name: "John S. Baras", key: baras }
  - { name: "Calin Belta", key: belta }
card_image: /assets/research/ternary-logic/media/card-light.jpg
card_image_dark: /assets/research/ternary-logic/media/card-dark.jpg
card_image_alt: "A stream of true, unknown and false samples enters a four-cell shift register, and three AND gates give the verdict unknown."
toc:
  sidebar: left
---

<link rel="stylesheet" href="{{ '/assets/research/common/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/research/ternary-logic/css/ternary.css' | relative_url }}">
{% for f in site.static_files %}{% if f.path contains '/assets/research/ternary-logic/css/' and f.name != 'ternary.css' %}<link rel="stylesheet" href="{{ f.path | relative_url }}">
{% endif %}{% endfor %}

<p class="rx-byline">Collaborators: {% include research_collaborators.liquid people=page.collaborators %}</p>

<figure class="rx-fig rx-hero" data-rx="spot-monitor" data-media="{% for f in site.static_files %}{% if f.path contains '/assets/research/ternary-logic/media/' %}{{ f.name }} {% endif %}{% endfor %}">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Spot on a parkour course.</strong> Three monitors of one hazard requirement: the offline label, the exact online monitor, and the learned circuit of 1,591 ternary logic gates, evaluated live.</figcaption>
</figure>

A Boston Dynamics Spot model runs a procedurally generated parkour course, simulated in Isaac Lab on the Newton physics engine. A monitor watches each run for hazards, 25 times a second, through seven predicates computed from the recording.

The learned monitor is a circuit of 1,591 logic gates whose wires carry three values: satisfied, violated and unknown. We train such a circuit by gradient descent, harden it to lookup tables, and use a solver to compare it with the exact online monitor.

## Circuits that can answer unknown

A logic gate network is a neural network in which every neuron is a two-input logic gate. After training it is an ordinary digital circuit: cheap to evaluate, readable gate by gate, and ready to hand to a solver. Differentiable logic gate networks made this practical for Boolean gates.

Here each wire carries three values: false, true and unknown. The third value is not a probability. In Kleene's three-valued logic it says that the inputs seen so far do not determine the answer. A circuit over these values can decline to answer, and the logic says when it must.

<div class="rx-thread">
  <a href="#a-neuron-that-is-a-polynomial"><span class="rx-thread-n">1</span><span><strong>Training.</strong> A polynomial neuron reaches all 19,683 ternary gates with nine parameters. NeuS 2026.</span></a>
  <a href="#from-a-circuit-to-a-monitor"><span class="rx-thread-n">2</span><span><strong>Recurrence.</strong> A recurrent cell monitors temporal logic online and loses information the way the logic prescribes. CDC 2026.</span></a>
  <a href="#gradients-through-a-ternary-specification"><span class="rx-thread-n">3</span><span><strong>Control.</strong> The same polynomials differentiate a ternary temporal logic specification with respect to a trajectory. arXiv 2610.04662.</span></a>
  <a href="#ongoing-longer-horizons-and-an-exact-check"><span class="rx-thread-n">4</span><span><strong>Ongoing.</strong> Gated cells for longer horizons, checked against an exact monitor by a solver. This is the circuit on the quadruped.</span></a>
</div>

## Three truth values

Write False as $$-1$$, Unknown as $$0$$ and True as $$+1$$. Kleene's strong three-valued logic, $$K_3$$, defines the connectives on these values: conjunction is the minimum, disjunction is the maximum and negation flips the sign. The values carry two orders: the numerical order $$-1 < 0 < +1$$, and the information order $$\sqsubseteq$$, which puts Unknown below both False and True and leaves the two decided values incomparable.

<figure class="rx-fig" data-rx="kleene-tables">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Kleene's connectives and the two orders.</strong></figcaption>
</figure>

## Learning a circuit, and where the Boolean recipe stops

In a differentiable logic gate network each neuron has two fixed input wires and a learned distribution over the 16 Boolean gates of two inputs.

<figure class="rx-fig" data-rx="softmax-gates">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>A Boolean logic gate neuron.</strong> Training computes a mixture of 16 gates; hardening keeps one.</figcaption>
</figure>

Two things stand in the way of three values. The trained network and the deployed circuit are different functions until every distribution has collapsed. And there are $$q^{q^2}$$ two-input gates over $$q$$ truth values, 16 for $$q = 2$$ and $$3^9 = 19{,}683$$ for $$q = 3$$: a learned distribution over 19,683 gates in every neuron is not a workable parameterization.

## A neuron that is a polynomial

<p class="rx-paper"><strong>NeuS 2026.</strong> <a href="https://arxiv.org/abs/2603.00302">arXiv:2603.00302</a> · <a href="https://github.com/sdamera95/DiffTernLGN">code</a></p>

We introduce polynomial surrogate training (PST), which drops the distribution over gates and parameterizes the function itself. A neuron is a polynomial of degree two in each of its two inputs,

$$
p_{\mathbf{w}}(a, b) = \mathbf{w}^\top \mathbf{m}(a, b), \qquad \mathbf{m}(a, b) = [\,1,\; a,\; b,\; ab,\; a^2,\; b^2,\; a^2 b,\; a b^2,\; a^2 b^2\,]^\top ,
$$

with nine coefficients $$\mathbf{w}$$. A two-input ternary gate is a table of nine outputs, one for each pair of inputs in $$\{-1, 0, +1\}^2$$, and the nine monomials evaluated at those pairs form an invertible matrix $$\mathbf{V}$$. So $$\mathbf{t} = \mathbf{V}\mathbf{w}$$: every one of the 19,683 gates is some choice of $$\mathbf{w}$$, and the neuron needs nine parameters where a distribution over gates would need 19,683.

Between the grid points the polynomial is smooth, so the network trains by ordinary backpropagation. The loss has two terms,

$$
\mathcal{L}(\mathbf{W}) = \mathcal{L}_{\text{task}}(\mathbf{W}) + \lambda(t)\, \mathcal{R}_A(\mathbf{W}), \qquad
\mathcal{R}_A(\mathbf{W}) = \frac{1}{N} \sum_{j=1}^{N} \frac{1}{9} \sum_{(a,b)} \operatorname{dist}\!\big(p_{\mathbf{w}_j}(a, b),\, \{-1, 0, +1\}\big)^2 .
$$

The commitment term $$\mathcal{R}_A$$ measures how far each neuron's nine outputs are from the nearest truth values. Its weight grows during training, so the network first fits the task and is then drawn toward a circuit, with no gate chosen in advance.

Hardening rounds each of the nine outputs to the nearest truth value, so every trained neuron becomes one of the 19,683 gates. We prove that the gap between the trained network and its hardened circuit is bounded by this commitment loss, which vanishes at convergence: for soft tables $$\mathbf{t}_j$$ and hardened tables $$\bar{\mathbf{t}}_j$$,

$$
\mathcal{R}_A(\mathbf{W}) = \frac{1}{N} \sum_{j=1}^{N} \frac{1}{9} \,\lVert \mathbf{t}_j - \bar{\mathbf{t}}_j \rVert_2^2 .
$$

The bound is data-independent: it holds for every input and not only for the training set.

<figure class="rx-fig" data-rx="pst-neuron">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>One PST neuron.</strong> Nine coefficients, nine outputs; training pulls them to a gate and hardening rounds them.</figcaption>
</figure>

On CIFAR-10 this hardening gap contracts with overparameterization, across networks from 48 thousand to one million neurons.

<figure class="rx-fig" data-rx="scaling-gap">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>CIFAR-10, 48 thousand to one million neurons.</strong> Ternary networks match the Boolean baseline within half a point from 96 to 512 thousand neurons and train 1.2 to 2 times faster. The hardening gap narrows from 13.8 to 5.1 points.</figcaption>
</figure>

Training selects between nine and fourteen thousand distinct ternary gates across these networks, where a Boolean network has sixteen to choose from.

The third value buys the option to abstain. On synthetic tasks we find that the Unknown output acts as a Bayes-optimal uncertainty proxy, and that ternary circuits surpass binary accuracy once low-confidence predictions are filtered. On the Wisconsin breast cancer data the circuit commits to a class only when that class's output wires sum to at least a margin $$T$$ and the other class's to at most $$-T$$; otherwise it outputs Unknown and the patient is referred to a clinician.

<figure class="rx-fig" data-rx="wdbc-abstention">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Abstention on the Wisconsin breast cancer data.</strong> Accuracy on decided patients rises from 94.7% to 98.7% at 77% coverage, and missed malignant cases fall from 7.9% to 2.1%.</figcaption>
</figure>

## From a circuit to a monitor

<p class="rx-paper"><strong>CDC 2026.</strong> <a href="https://arxiv.org/abs/2605.24649">arXiv:2605.24649</a></p>

Signal temporal logic (STL) states requirements on signals over time. A runtime monitor reads the signal one sample at a time, and a requirement that refers to the future stays undecided until the samples seen determine it. A recurrent neural network can learn to predict the verdict from the prefix, but it gives no guarantee when an input is lost: a dropped sensor reading can silently flip its verdict from safe to unsafe.

The recurrent differentiable ternary logic gate network (R-DTLGN) is, to our knowledge, the first recurrent architecture that couples learned temporal prediction with formal degradation guarantees rooted in three-valued logic. It is a cell of PST neurons that maps the current predicate values $$p_t$$ and its previous state $$h_{t-1}$$, both vectors of truth values, to the next state and a verdict:

$$
h_t = F(p_t, h_{t-1}), \qquad h_0 = \bot = (0, \ldots, 0).
$$

It trains through the polynomial surrogates and hardens to a circuit of ternary gates. The state starts at all-unknown: the monitor has seen nothing.

### Which gates the cell may use

The guarantees come from restricting the gates, and the restriction uses both orders. A gate is numerically monotone if raising an input never lowers the output, and information monotone if replacing an unknown input by a decided one never changes an output that was already decided. Of the 19,683 two-input gates, 175 are numerically monotone, 197 are information monotone and 20 are both.

The recurrent part of an STL monitor fits inside this restriction. A bounded "always" is a conjunction over a window of past samples and a bounded "eventually" is a disjunction over one, so the memory an STL monitor needs is a shift register with AND and OR gates, which belong to both vocabularies.

<figure class="rx-fig" data-rx="delay-line">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>A temporal operator as a recurrent ternary circuit.</strong></figcaption>
</figure>

### What the restriction guarantees

A cell built from information monotone gates has two properties at every time step.

*Principled abstention.* If no gate is constant, then $$F(\bot, \bot) = \bot$$: with no input and no memory the cell reports unknown.

*Monotonicity in input certainty.* For a fixed state $$h$$,

$$
p \sqsubseteq p' \;\Longrightarrow\; F(p, h) \sqsubseteq F(p', h).
$$

Replacing a predicate by unknown can make the output less determined. It cannot change a satisfied verdict into a violated one or the reverse.

With a fixed input, iterating an information monotone update from the all-unknown state gains information at every step and reaches a fixed point within as many steps as the state has trits. The formula also sizes the cell: each temporal operator adds to a count $$B(\varphi)$$ according to the length of its window, and we show that a state of $$B(\varphi)$$ trits is enough to realize the monitor.

### What the experiments show

We evaluate six bounded specifications on 816 PointMaze navigation trajectories of 20 steps, against an Elman recurrent network of the same state size. Labels are built in two ways, CtQ and QtC, which compute robustness before or after the signal is quantized to three values; QtC produces more unknown labels.

<figure class="rx-fig" data-rx="pointmaze-table">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>PointMaze, six specifications.</strong> A causal evaluator resolves 38.2% of steps; the hardened circuits reach 69.8% and 64.0%. Under loss of a predicate the QtC circuit keeps 96.7% of its verdicts.</figcaption>
</figure>

The CtQ circuit matches or exceeds the recurrent network on four of the six specifications. What sets the circuits apart is their behaviour when inputs are lost.

<figure class="rx-fig" data-rx="dropout-replay">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Losing predicates one at a time.</strong> The QtC circuit never switches to the opposite verdict and answers unknown once all inputs are gone.</figcaption>
</figure>

## Gradients through a ternary specification

<p class="rx-paper"><strong>Under review, 2026.</strong> <a href="https://arxiv.org/abs/2610.04662">arXiv:2610.04662</a></p>

In the third paper, led by Ryan Matheu, we run the idea in the other direction: the specification is known. It is unrolled over a finite horizon into a network of Kleene gates on the predicate values along a trajectory, with a constant Unknown wherever a window runs past the end of the trajectory. The gates are the fixed polynomials of $$K_3$$,

$$
p_\wedge(x, y) = \tfrac{1}{2}\left(x + y + xy - x^2 - y^2 + x^2 y^2\right), \qquad
p_\vee(x, y) = \tfrac{1}{2}\left(x + y - xy + x^2 + y^2 - x^2 y^2\right),
$$

which equal minimum and maximum on the three truth values. The aim is an objective that a trajectory optimizer can differentiate.

One real number per wire does not give a usable objective. The conjunction of $$x$$ with Unknown is $$\tfrac{1}{2}(x - x^2)$$, which decreases as $$x$$ moves from one half toward True, and Unknown and an even mix of True and False share a mean and differ only in second moment.

Our answer is to treat each predicate as a random truth value: the measured quantity is perturbed by a small noise, so the predicate is True, Unknown or False with probabilities that depend smoothly on the trajectory. Each wire carries the mean $$m$$ and the second moment $$q$$ of a random truth value, the gates propagate both in closed form, and the probability that the specification is satisfied is read at the output as

$$
\Pr(Z^{\varphi} = +1) = \frac{m + q}{2}.
$$

When the noise is removed the moments are those of a fixed truth value and the network returns the exact Kleene verdict, so the same network serves as the objective during optimization and as the checker afterwards.

<figure class="rx-fig" data-rx="moment-wires">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Moment propagation through a specification's gate network.</strong> At zero noise every wire is a Kleene truth value.</figcaption>
</figure>

We use this objective for gradient-based control of a seven-joint manipulator in simulation. An open-loop plan picks up an item, holds it in front of a scanner if it has not been inspected, and places it in a bin. A model predictive controller picks an item from a moving conveyor and falls back to a second bin when a co-worker's arm blocks the first.

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/ternary-logic/media/ttl-openloop-snapshots.png' | relative_url }}" width="1671" height="344" loading="lazy" alt="Four frames of a robot arm: before the grasp at 0.6 seconds, grasping a red cube at 1.9 seconds, holding it up to a scanner post at 2.5 seconds, and releasing it into a bin at 4.4 seconds. A red line traces the path of the tool.">
  <img src="{{ '/assets/research/ternary-logic/media/ttl-mpc-snapshots.png' | relative_url }}" width="1671" height="239" loading="lazy" alt="Four frames of a robot arm at a conveyor belt with two bins: grasping an item off the belt at 2.1 seconds, switching to bin B when bin A is blocked at 2.4 seconds, carrying the item at 4.0 seconds, and releasing it into bin B at 6.0 seconds.">
  <figcaption><strong>Open-loop plan and closed-loop control.</strong> A human arm at the first bin makes the controller switch to the second.</figcaption>
</figure>

The third value matters most in closed loop. A task that is not finished at the controller's horizon is neither satisfied nor violated: Boolean semantics has to call it violated, and the ternary semantics reads it as unknown.

## Ongoing: longer horizons and an exact check

<p class="rx-paper"><strong>Under review, 2026.</strong> <a href="https://arxiv.org/abs/2612.22822">arXiv:2612.22822</a></p>

Our current work, on gated recurrent ternary logic gate networks (GR-DTLGN), extends the recurrent monitor to long windows, checks the hardened circuit exactly against a reference monitor, and moves to a harder testbed, the quadruped. The recorded runs are driven by a teacher policy that sees the terrain; a student policy distilled from it sees only depth images and its own joints.

<figure class="rx-fig">
  <video controls playsinline muted loop preload="none" width="1280" height="720" poster="{{ '/assets/research/ternary-logic/media/spot-lane3-orin-poster.jpg' | relative_url }}" aria-label="A simulated Spot quadruped walks along a walled lane, climbs over a pile of black blocks and approaches a ramp. The camera follows from behind and above.">
    <source src="{{ '/assets/research/ternary-logic/media/spot-lane3-orin.mp4' | relative_url }}" type="video/mp4">
  </video>
  <figcaption><strong>One lane of the course.</strong> The student policy runs on a Jetson AGX Orin in the loop.</figcaption>
</figure>

### A gated cell

Specifications for a legged robot look back and ahead over twenty or more samples, where the PointMaze windows were at most four. Like the gates of an LSTM, the gated cell gives each state trit a direct path through time: a stack of PST layers produces a selector $$g_f$$ and a candidate $$g_w$$ for every state trit, and the state is updated by

$$
c_t = g_f \odot h_{t-1} + (\mathbf{1} - |g_f|) \odot g_w, \qquad h_t = \operatorname{clip}(c_t).
$$

At the three truth values the selector has three exact meanings: $$+1$$ keeps the trit, $$-1$$ negates it, and $$0$$ overwrites it with the candidate. Here $$0$$ means write and not unknown, so a gated cell learns when to abstain instead of inheriting it from its gates, and we check the hardened circuit exactly.

### Checking the circuit against an exact monitor

A hardened cell is a finite-state machine over three values built from lookup tables, so a solver can reason about it exactly. We check it against the exact online monitor of the same specification, itself a ternary circuit of registers and Kleene gates, on every admissible input sequence.

The output is a code of eight trits, one for each of eight thresholds on the robustness of the specification. The checked property is conformance at a tolerance bound: wherever the exact monitor has decided a verdict, the circuit's code is not on the opposite side by more than a chosen number of thresholds, and at bound 1 it never reports the opposite verdict.

We pose the question to the Z3 solver by bounded model checking from the start state, and extend it to every horizon by induction over the product of the two machines. The same construction gives a composite monitor that agrees with the exact one on every decided tick: the exact monitor overrides the learned circuit wherever it has decided.

## Papers and code

- S. S. Damera, R. Matheu, A. G. Puranic, J. S. Baras. *Polynomial surrogate training for differentiable ternary logic gate networks.* NeuS 2026. [arXiv:2603.00302](https://arxiv.org/abs/2603.00302). Code: [sdamera95/DiffTernLGN](https://github.com/sdamera95/DiffTernLGN).
- S. S. Damera, R. Matheu, A. G. Puranic, J. S. Baras, C. Belta. *On the stability and realizability of recurrent polynomial surrogate ternary logic gate networks.* CDC 2026. [arXiv:2605.24649](https://arxiv.org/abs/2605.24649).
- R. Matheu, S. S. Damera, J. S. Baras, C. Belta. *Differentiable ternary temporal logic semantics with polynomial surrogate networks.* Under review, 2026. [arXiv:2610.04662](https://arxiv.org/abs/2610.04662).
- S. S. Damera, R. Matheu, J. S. Baras, C. Belta. *Runtime monitoring of robot behavior with model-checked differentiable ternary logic networks.* Under review, 2026. [arXiv:2612.22822](https://arxiv.org/abs/2612.22822).

<script type="module" data-rx-area="ternary-logic" src="{{ '/assets/research/common/js/main.js' | relative_url }}"></script>
