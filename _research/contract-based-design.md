---
layout: page
title: Contract-Based Design
description: Delegation as Quotient and a Contract Kernel for Agentic Robot Autonomy Stacks
meta_description: "A guided account of contract-based agentic systems engineering: a SysML v2 requirement read as an assume/guarantee contract, the contract quotient as the requirement handed to a design agent, a contract kernel that computes and evaluates it, and multi-aspect contracts for autonomous robots."
importance: 3
listed: true
papers: "arXiv 2610.33349 · Multi-Aspect Contracts for the Design of Autonomous Robots"
idea: "We compute the requirement to hand a design agent: the contract quotient of the system requirement by the fixed components' contracts. Of 384 candidate governors it admits 12, all safe, where a mission-only requirement admits 112, of which 88 are unsafe."
collaborators:
  - { name: "Ryan Matheu", key: matheu }
  - { name: "John S. Baras", key: baras }
  - { name: "Calin Belta", key: belta }
card_image: /assets/research/contract-based-design/media/card.jpg
card_image_alt: "A warehouse robot 1.61 m from a walking worker, with its 0.40 m limit drawn around it."
toc:
  sidebar: left
---

<link rel="stylesheet" href="{{ '/assets/research/common/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/research/contract-based-design/css/contract.css' | relative_url }}">
{% for f in site.static_files %}{% if f.path contains '/assets/research/contract-based-design/css/' and f.name != 'contract.css' %}<link rel="stylesheet" href="{{ f.path | relative_url }}">
{% endif %}{% endfor %}

<p class="rx-byline">Collaborators: {% include research_collaborators.liquid people=page.collaborators %}</p>

<figure class="rx-fig rx-hero" data-rx="three-deliveries">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Three deliveries, one draw.</strong> A delivery admitted by the mission-only harness passes within 0.22 m of the worker against the required 0.40 m.</figcaption>
</figure>

A component that an agent builds from a prompt can satisfy the prompt and still break the system it joins, because the prompt omits what its neighbours assume of it. Here one language model designed the local controller of a warehouse robot under three requirements, and three of its deliveries run on the same draw. The one designed under a mission-only requirement passed its own tests and comes within 0.22 m of a worker it must keep 0.40 m from. The one designed under the requirement that C-BASE computes stops in time, and that requirement flags the unsafe delivery before the breach.

<figure class="rx-fig" data-rx="cbase-overview">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>C-BASE at a glance.</strong> The requirement handed to the design agent is computed from the architecture model, and the evidence returns to it.</figcaption>
</figure>

The requirement to hand over is computed, not written. A SysML v2 requirement with assumed and required constraints is an assume/guarantee contract, so when a system requirement is decomposed over fixed neighbours, the open component's requirement is the contract quotient: the weakest sound requirement, and again a SysML v2 requirement. Its required constraints carry the neighbours' assumptions, which a requirement for the mission alone drops and unit tests with mocked neighbours cannot reach. Of 384 candidate governors in the case study, the computed requirement admits 12, all safe, and the mission-only requirement admits 112, of which 88 are unsafe.

<ol class="rx-thread">
  <li><a href="#requirements-as-contracts"><span class="rx-thread-n">1</span><span><strong>Delegation as quotient.</strong> A SysML v2 requirement is a contract, and the quotient of the system requirement by the fixed components' contracts is the requirement to hand over.</span></a></li>
  <li><a href="#the-contract-kernel"><span class="rx-thread-n">2</span><span><strong>The contract kernel.</strong> One contract object is computed, rendered, compiled and evaluated from the architecture model to the live robot.</span></a></li>
  <li><a href="#agentic-orchestration"><span class="rx-thread-n">3</span><span><strong>Agentic orchestration.</strong> A language model designs the open component against the computed requirement, and its deliveries are admitted on evidence.</span></a></li>
  <li><a href="#multi-aspect-contracts"><span class="rx-thread-n">4</span><span><strong>Multi-aspect contracts.</strong> Structure, budgets and behaviour are specified in their own formalisms, and delegation computed one aspect at a time is sound exactly when the reliance among the aspects is a partial order.</span></a></li>
</ol>

## Requirements as contracts

A contract is a pair of assertions $$\mathcal{C}=(A,G)$$ over the behaviours of a system, an assumption and a guarantee, and a component $$M$$ implements it when $$M\cap A\subseteq G$$. A SysML v2 requirement definition with assumed constraints $$\varphi_A$$ and required constraints $$\varphi_G$$ is read as an implication, so it denotes the saturated contract $$(\varphi_A,\;\varphi_G\vee\neg\varphi_A)$$. The perception of the warehouse robot bounds the age and the error of its reports only while the controller turns slowly with a person in view:

$$
\mathcal{C}_{\mathrm{P}}=\Big(\,\Box\big(\mathrm{fov}\rightarrow\lvert w\rvert\le 0.8\big),\;\;\Box\big(\mathrm{age}\le 0.40\big)\,\wedge\,\Box\big(\mathrm{fov}\rightarrow c_{\mathrm{rep}}\le c_{\mathrm{stamp}}+0.30\big)\Big).
$$

where $$\lvert w\rvert$$ is the commanded yaw rate and $$c_{\mathrm{rep}}$$, $$c_{\mathrm{stamp}}$$ are the reported and the true clearance. Assertions are written in Signal Temporal Logic, which is closed under the operations below.

## The contract algebra

For saturated contracts $$\mathcal{C}_1=(A_1,G_1)$$ and $$\mathcal{C}_2=(A_2,G_2)$$, refinement, composition and the quotient are

$$
\begin{aligned}
\mathcal{C}_1\preccurlyeq\mathcal{C}_2 \;&\iff\; A_1\supseteq A_2 \ \text{ and } \ G_1\subseteq G_2,\\
\mathcal{C}_1\otimes\mathcal{C}_2 \;&=\; \big((A_1\cap A_2)\cup\neg(G_1\cap G_2),\;\; G_1\cap G_2\big),\\
\mathcal{C}_1/\mathcal{C}_2 \;&=\; \big(A_1\cap G_2,\;\; (G_1\cap A_2)\cup\neg(A_1\cap G_2)\big).
\end{aligned}
$$

The quotient answers what composition leaves open: given the whole and one part, what must the other part be? Its universal property is

$$
\mathcal{C}_2\otimes\mathcal{C}\;\preccurlyeq\;\mathcal{C}_1 \quad\iff\quad \mathcal{C}\;\preccurlyeq\;\mathcal{C}_1/\mathcal{C}_2 ,
$$

so the quotient is the largest contract whose composition with $$\mathcal{C}_2$$ refines $$\mathcal{C}_1$$. On the warehouse robot, a requirement the controller can check comes down to the reported clearance it demands and the fastest turn it allows, and each such requirement is sound exactly when it refines the quotient. With a current report the sound ones have a corner, 0.74 m and 0.8 rad/s, which is the dispatched requirement derived below.

<figure class="rx-fig" data-rx="requirement-map">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Which requirements are sound.</strong> A requirement for the controller is sound exactly when it is at least as strict as the quotient.</figcaption>
</figure>

## Delegation as the quotient

Write $$\mathcal{C}_{\mathrm{sys}}$$ for the system requirement and $$\mathcal{C}_{\mathrm{sib}}=\mathcal{C}_1\otimes\cdots\otimes\mathcal{C}_k$$ for the composition of the fixed components' contracts. A requirement $$\mathcal{C}$$ for the open component is sound when $$\mathcal{C}_{\mathrm{sib}}\otimes\mathcal{C}\preccurlyeq\mathcal{C}_{\mathrm{sys}}$$, and the most permissive sound requirement is the quotient

$$
\mathcal{C}_q \;=\; \mathcal{C}_{\mathrm{sys}}/\mathcal{C}_{\mathrm{sib}} .
$$

Handing it over leaves the designer every implementation that any sound requirement allows.

### Preservation obligations

Let $$(\varphi_A,\varphi_G)$$ be the system contract and $$(\alpha_i,\gamma_i)$$ the stated pair of the $$i$$-th fixed component, with $$\alpha=\alpha_1\wedge\cdots\wedge\alpha_k$$ and $$\gamma_{\mathrm{sib}}=\bigwedge_i(\gamma_i\vee\neg\alpha_i)$$. The quotient is

$$
\mathcal{C}_q \;=\; \Big(\varphi_A\wedge\gamma_{\mathrm{sib}},\;\; (\varphi_G\wedge\alpha)\;\vee\;\neg(\varphi_A\wedge\gamma_{\mathrm{sib}})\Big).
$$

Its guarantee requires the mission $$\varphi_G$$ and every conjunct of $$\alpha$$: the neighbours' assumptions become obligations on the delegated component. For the controller of the warehouse robot,

$$
\begin{aligned}
\varphi_G \;&=\; \big(\lvert v\rvert\le 0.5\,\wedge\,c_{\mathrm{true}}^{+}\ge 0.40\big)\;\mathcal{U}_{[0,\,90\,\mathrm{s}]} &&\\
&\qquad\big(\mathrm{rest}\,\wedge\,g_{\mathrm{true}}\le 0.10\,\wedge\,y_{\mathrm{true}}\le 0.15\big)\;\wedge\;\Box\big(\lvert v\rvert\le 0.5\big), &&\\
\alpha \;&=\; \Box\big(\mathrm{fov}\rightarrow\lvert w\rvert\le 0.8\big) &&\text{perception}\\
&\quad\;\wedge\;\Box\big(\mathrm{stop}\rightarrow\lvert w\rvert_{\mathrm{pre\text{-}stop}}\le 1.0\big) &&\text{localization}\\
&\quad\;\wedge\;\Box\big(\lvert w\rvert\le 1.0\big) &&\text{drive}
\end{aligned}
$$

where $$c_{\mathrm{true}}^{+}$$ is the true clearance up to the next control tick and $$\lvert w\rvert_{\mathrm{pre\text{-}stop}}$$ the largest yaw rate over the 2.0 s before a stop. When a neighbour's contract changes, the quotient changes with it.

<figure class="rx-fig" data-rx="quotient-derivation">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Assumptions become obligations.</strong> Beside the mission, the quotient requires the three yaw-rate bounds that perception, localization and the drive assume.</figcaption>
</figure>

### A mission-only requirement is unsound

A task statement that gives the mission alone corresponds to the mission-only requirement $$\mathcal{C}_{\mathrm{naive}}$$, in which the fixed components are taken as ideal, every report exact and current. For the warehouse robot it asks

$$
\big(\lvert v\rvert\le 0.5\,\wedge\,c_{\mathrm{rep}}\ge 0.40\big)\;\mathcal{U}_{[0,\,90\,\mathrm{s}]}\;\big(\mathrm{rest}\,\wedge\,g_{\mathrm{est}}\le 0.10\,\wedge\,y_{\mathrm{est}}\le 0.15\big).
$$

Wherever a legal behaviour leaves the ideal, keeps or excuses every fixed guarantee and fails the mission, this requirement is unsound: $$\mathcal{C}_{\mathrm{sib}}\otimes\mathcal{C}_{\mathrm{naive}}\not\preccurlyeq\mathcal{C}_{\mathrm{sys}}$$. Unit tests against ideal stand-ins generate no such behaviour, so they give the same verdicts to an implementation of the mission-only requirement and to one of the quotient, however many traces they run.

## From the quotient to a dispatched requirement

The quotient's mission conjunct reads signals the controller does not observe: it sees the clearance only as a report that may be 0.40 s old and overstate it by 0.30 m. The contract kernel therefore strengthens the quotient into a dispatched requirement $$\mathcal{C}_{\mathrm{disp}}\preccurlyeq\mathcal{C}_q$$ over the controller's observables, through declared lemmas that budget every tolerance. For the clearance the lemma is

$$
c_{\mathrm{true}}^{+}\;\ge\;c_{\mathrm{rep}}-e_{\mathrm{p}}-\delta_{\mathrm{r}}-s_{\mathrm{r}}^{+}-\delta_{\mathrm{p}}-v_{\mathrm{a}}\,(\mathrm{age}+\mathrm{gap}),
$$

and the mission's until becomes

$$
\begin{aligned}
&\big(\lvert v\rvert\le 0.5\,\wedge\,c_{\mathrm{rep}}\ge 0.74+s_{\mathrm{r}}^{+}+1.5\,(\mathrm{age}+\mathrm{gap})\big)\;\mathcal{U}_{[0,\,90\,\mathrm{s}]}\\
&\qquad\big(\mathrm{rest}\,\wedge\,g_{\mathrm{est}}\le 0.05\,\wedge\,y_{\mathrm{est}}\le 0.12\big).
\end{aligned}
$$

<figure class="rx-fig" data-rx="shift-observables">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Tolerances become the margin.</strong> 0.40 m of true clearance becomes 0.74 m of reported clearance, and the dock tolerances become 0.05 m and 0.12 rad on the estimate.</figcaption>
</figure>

## The contract kernel

The requirement is one object from the architecture model to the live robot. The contract kernel computes the quotient and the dispatched requirement from the contracts in the SysML v2 model, and the work order, the admission test and the live evaluation are all built from that object, so the agent is scored on the formulas it receives. The evidence returns to the model, linked to the requirement it verifies. The algebra is machine-checked in Lean 4: the universal property of the quotient, the soundness of the delegated contract and of every requirement that refines it, and the person margin inequality.

<figure class="rx-fig" data-rx="one-contract">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>One clause, one object.</strong> The kernel writes each clause into the architecture model and builds the work order and the evaluator from the same object.</figcaption>
</figure>

## Agentic orchestration

The design agent is a language model that writes the controller or selects its design, and revises it on counterexamples. In the case study it is a local Qwen model served by Ollama, asked in turn for a whole controller, a governor and a selection of a governor from a menu, with up to six rounds each. The harness refused every controller and governor it wrote, and its first admitted delivery was a selection from the menu.

<figure class="rx-fig" data-rx="orchestration">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The harness gates every delivery.</strong> The harness refused every controller and governor the language model wrote and admitted its selection from the menu on all 482 scenarios.</figcaption>
</figure>

A delivery is accepted on live episodes scored from ground truth. If $$N$$ independent episodes all satisfy a requirement, then with confidence $$1-\beta$$

$$
\Pr\big[\text{an episode violates the requirement}\big]\;\le\;1-\beta^{1/N}.
$$

## A delegated robot controller

The case study delegates the local controller of a Carter warehouse robot in NVIDIA Isaac Sim. The robot drives a 12 m route and must rest at the dock by 90 s, never faster than 0.5 m/s and never closer than 0.40 m to a worker who crosses its path. One language model designed the controller under the dispatched requirement, under the mission-only requirement and under a natural-language task that states every bound in words.

Admission separates the requirements. Of the 384 governors in the menu, the dispatched requirement admits 12, all safe with the fixed components at their contract bounds, and the mission-only requirement admits 112, of which 88 are unsafe there. Under the mission-only requirement the agent's first selection fell among the 24 safe entries, and three of twenty further selections with fresh seeds fell among the 88; the first of those three went to the live system. The derived requirement also follows its neighbours: on the 288 governors without memory, under every variant of the neighbours' contracts, the quotient admits exactly the safe governors, and the mission-only requirement admits the same 120 of the 288.

<figure class="rx-fig" data-rx="contract-variants">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The quotient follows the neighbours.</strong> In every variant the quotient admits exactly the safe governors, and the mission-only requirement admits the same 120 of 288.</figcaption>
</figure>

Live, every delivery kept the worker safe on the 30 standard scenarios, so ordinary testing does not separate them. The delivery under the dispatched requirement kept both requirements in all 30 episodes and came no closer than 1.45 m, which bounds the probability of a violating episode by 0.095 at confidence 0.95. With the neighbours at the edge of their contracts, the unsafe delivery came within 0.14 m of the worker and broke the clearance in 6 of 22 episodes, with every fixed component inside its guarantee.

<figure class="rx-fig" data-rx="live-results">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The deliveries live.</strong> The delivery under the dispatched requirement stays more than 1.4 m from the worker, and the unsafe mission-only delivery comes within 0.14 m of her against the required 0.40 m.</figcaption>
</figure>

The preservation obligations refuse what the mission cannot see. A controller that spins at 1.2 rad/s before the dock is admitted by the mission-only harness in every scenario and refused by the dispatched requirement in every scenario. Live, in 9 of 9 episodes, the estimate docked while the robot stood 0.26 m from the dock.

## A system of systems on Isaac ROS

The ongoing study moves the delegation onto a full autonomy stack: a Nova Carter in Isaac Sim running Isaac ROS, with cuVSLAM visual odometry, the nvblox distance field, and perception of people by a YOLOv8 detector and Segment Anything 2. Four constituents are taken off the shelf, a charging dock is the fifth, and the open constituent is the policy that turns what they publish into a velocity command, on a shuttle run through cluttered aisles among four workers.

<figure class="rx-fig" data-rx="stack-explorer">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The stack and its contracts.</strong> Every assumption a fixed constituent places on the policy's command is a preservation obligation of the policy's computed requirement.</figcaption>
</figure>

The delegation runs on Strands Labs software. The policy is a policy class of Strands Robots, and the delegate is a Strands AI Function whose post-conditions are the kernel's, one per guarantee conjunct. We compare three conditions, with the agent, the round budget, the scenarios and the live draws held the same in each.

<div class="rx-table" markdown="1">

| Condition | The delegate receives | The harness world |
| --- | --- | --- |
| Natural language | the mission in a sentence | none: the interface check, then the live run |
| Benchmark specification | the system guarantee on the simulator's truth, as the success and failure clauses of a Strands Robots 0.5 benchmark | ideal: every stand-in exact |
| C-BASE | the dispatched contract, rendered from the kernel object and judged by its compiled program | bounds: every stand-in at its calibrated bound |

</div>

## Multi-aspect contracts

<p class="rx-paper"><strong>Paper 2.</strong> S. S. Damera, R. Matheu, J. S. Baras, C. Belta. <em>Multi-aspect contracts for the design of autonomous robots.</em> 2026.</p>

A robot component is specified in several aspects, each in its own formalism: structure as a typed graph, budgets as polyhedral constraints, behaviour in signal temporal logic. A multi-aspect contract is the tuple $$\mathbf{C}=(C_j)_{j\in J}$$ of per-aspect contracts, with its operations computed one aspect at a time. A reliance relation $$\preceq$$ on the aspects records which assumptions each aspect's guarantee relies on, and gives the tuple one contract:

$$
A_{\preceq}=\bigcup_{i}\;\bigcap_{j\in\preceq(i)}\mathrm{cyl}_j A_j,
\qquad
G_{\preceq}=\bigcap_{i}\Big(\mathrm{cyl}_i G_i\;\cup\bigcup_{j\in\preceq(i)}\mathrm{cyl}_j\neg A_j\Big).
$$

Aspect-wise composition and delegation are sound for all tuples exactly when the reliance relation is a partial order, so a specification can be split across formalisms and tools with soundness known beforehand. The theorem is machine-checked in Lean 4.

<figure class="rx-fig" data-rx="reliance-order">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>One aspect at a time.</strong> Aspect-wise composition and delegation are sound exactly when the reliance relation is a partial order.</figcaption>
</figure>

On a navigation stack of a differential-drive robot, the controller's contract is delegated in three aspects to a satisfiability solver, Pacti and a temporal-logic quotient. A reactive hold that meets the stopping rule of passive safety overdraws the battery at every stop distance tried, a predictive controller is certified, and the solver refuses its twin whose subscription the publisher's quality of service cannot serve, which no simulated run can refuse.


## Papers

- S. S. Damera, R. Matheu, J. S. Baras. *Contract-based agentic systems engineering: Delegation as quotient for assured system design.* 2026. [arXiv:2610.33349](https://arxiv.org/abs/2610.33349)
- S. S. Damera, R. Matheu, J. S. Baras, C. Belta. *Multi-aspect contracts for the design of autonomous robots.* 2026.
- The architecture models are built on the SysML v2 domain library for ROS 2: S. S. Damera, J. S. Baras. *A SysML v2 domain library for ROS2 robot architectures.* 2026. [arXiv:2610.33362](https://arxiv.org/abs/2610.33362)


<script type="module" data-rx-area="contract-based-design" src="{{ '/assets/research/common/js/main.js' | relative_url }}"></script>
