---
layout: page
title: Model-Based Systems Engineering for Robotics
description: Data-Driven Trade-off Analysis, a SysML v2 Library for ROS 2, and Differentiable Digital Twins from Architecture Models
meta_description: "A guided account of model-based systems engineering for autonomous robots: IDDMBSE, a data-driven loop on every step of the systems engineering V; hybrid model-based and data-driven trade-off analysis of a sensor suite; a SysML v2 domain library for ROS 2 with generated code and a conformance monitor; and differentiable digital twins generated from SysML v2 architecture models."
importance: 4
listed: true
papers: "ISSE 2024 · ISSE 2026 · arXiv 2610.33362 · Robot Architecture as Analysis"
idea: "We keep one architecture model at the centre of a robot's design and attach data to every step of the systems engineering V: a model-based stage prunes 8,192 candidate sensor suites to seven before any simulation runs. On SysML v2 the same model generates the robot's ROS 2 software, a monitor that checks the running system against it, and a differentiable digital twin."
collaborators:
  - { name: "Praveen M. S. Kumar", key: kumar }
  - { name: "Ryan Matheu", key: matheu }
  - { name: "Clinton Enwerem", key: enwerem }
  - { name: "John S. Baras", key: baras }
card_image: /assets/research/mbse/media/card-light.jpg
card_image_dark: /assets/research/mbse/media/card-dark.jpg
card_image_alt: "A SysML v2 attribute declaration with lines to the hip and knee joints of a quadruped robot drawn in side view."
toc:
  sidebar: left
---

<link rel="stylesheet" href="{{ '/assets/research/common/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/research/mbse/css/mbse.css' | relative_url }}">
{% for f in site.static_files %}{% if f.path contains '/assets/research/mbse/css/' and f.name != 'mbse.css' %}<link rel="stylesheet" href="{{ f.path | relative_url }}">
{% endif %}{% endfor %}

<p class="rx-byline">Collaborators: {% include research_collaborators.liquid people=page.collaborators %}</p>

Model-based systems engineering (MBSE) keeps one architecture model as the source of truth for a system's requirements, structure and behaviour, and decides among candidate designs by analysing that model. An autonomous robot strains the discipline: whether a learned perception module meets a requirement can only be established by running the stack. Part of a robot's design can be computed from models, and the rest has to be measured.

<figure class="rx-fig rx-hero" data-rx="three-suites">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Three sensor suites crossing a rock field.</strong> The suite that ranks first of ten on the model-based attributes ranks last once the measured attributes are in.</figcaption>
</figure>

Here three sensor suites cross one field of rocks, in the campaign released with the IDDMBSE tool chain: ten suites, 18 scenarios, 180 trials. On price, power and memory, a single depth camera ranks first of the ten; in the trials it reaches the goal in 44% of its draws and ranks last. We build the systems engineering of a robot around that split: models rule out what can be ruled out on paper, data is spent on what survives, and one architecture model holds the requirements, the structure and the evidence.

<figure class="rx-fig" data-rx="iddmbse-framework">
  <div class="rx-stage"><noscript><img src="{{ '/assets/research/mbse/media/iddmbse-framework.svg' | relative_url }}" width="894" height="448" style="display:block;max-width:100%;height:auto;border-radius:4px;background:#fff" alt="A flow from use case modeling through autonomy stack modeling of requirements, structural models and behavioral models, to behavior mapping and requirements allocation, to the IDDMBSE modeling hub, which exchanges data with simulation and testbed runs of the autonomy stack, on to design space exploration and trade-off analysis and to verification and validation, with feedback arrows to refine the architecture and to check design feasibility."></noscript></div>
  <figcaption><strong>IDDMBSE.</strong> The MBSE V-process with a data-driven loop at every step and SysML as the central representation.</figcaption>
</figure>

IDDMBSE adds a data-driven loop to every step of the systems engineering V. On SysML v2 we then make the architecture model the generator of the robot's ROS 2 software, of the monitor that checks the running system against it, and of a differentiable digital twin.

<ol class="rx-thread">
  <li><a href="#iddmbse-a-data-driven-loop-at-every-step"><span class="rx-thread-n">1</span><span><strong>IDDMBSE.</strong> The MBSE V-process with a data-driven loop at every step, anchored in SysML.</span></a></li>
  <li><a href="#trade-off-analysis-with-models-and-data"><span class="rx-thread-n">2</span><span><strong>Trade-off analysis.</strong> A model-based stage prunes the design space and a data-driven stage ranks the survivors.</span></a></li>
  <li><a href="#ros-2-in-sysml-v2"><span class="rx-thread-n">3</span><span><strong>ROS 2 in SysML v2.</strong> A domain library from which a robot model generates its ROS 2 package and a monitor of the running system.</span></a></li>
  <li><a href="#a-differentiable-twin-from-the-architecture-model"><span class="rx-thread-n">4</span><span><strong>A differentiable twin.</strong> The same model generates a differentiable digital twin, and trade studies are written in it as analysis cases.</span></a></li>
</ol>

## IDDMBSE: a data-driven loop at every step

<p class="rx-paper"><strong>ISSE 2026.</strong> <a href="https://arxiv.org/abs/2606.06727">arXiv:2606.06727</a> · <a href="https://github.com/SEIL-ISR/IDDMBSE">code</a></p>

The MBSE V-process constructs the structure of a system and its behaviour, maps behaviour onto structure, allocates requirements with traceability, analyses trade-offs over the resulting design space, and concludes with verification and validation.

MBSE asks what the system is, and machine learning asks what the system looks like in the wild. IDDMBSE spans both: it extends the V-process with a data-driven loop at every step, and it makes the autonomy stack a first-class architectural element: a SysML block with structural, behavioural and parametric ports that bind directly to a ROS 2 implementation.

The loop is driven by requirements and is frugal with data: inexpensive first-principles analysis prunes the candidates that can be ruled out, and the scarce budget of simulations and field experiments is spent on the survivors, where the model-based prior is least informative about whether a requirement is met.

We instantiate the methodology as an open-source tool chain around one SysML modeling hub. PERFECT maps SysML architectures to executable ROS autonomy stacks for performance evaluation, TRADES-X decomposes design-space exploration into a model-based optimization stage followed by a data-driven evaluation stage, and VERITAS combines formal, data-driven and runtime verification. We demonstrate the chain on a Trusted Autonomous Ground Robot in a contested-terrain Isaac Sim test range released with the tools.

## Trade-off analysis with models and data

<p class="rx-paper"><strong>ISSE 2024.</strong> <a href="https://doi.org/10.1109/isse63315.2024.10741117">doi:10.1109/isse63315.2024.10741117</a></p>

Choosing a sensor suite is a component selection problem: from a library of sensors, choose a subset that satisfies the constraints and optimizes the performance measures. The search is combinatorial, and the measures that matter most have no closed form, so we split the specifications.

Local specifications admit a functional model: the effective sensor coverage $$E$$ of the suite, its cost $$C$$, its memory usage $$R$$ and its power consumption $$P$$. Global specifications, the time to completion, the navigation optimality and the rate of necessitated human intervention, can only be evaluated by running the autonomy stack.

A design is a Boolean vector $$\bar{x}$$ over the $$k$$ sensors of the library, and the model-based optimization stage solves the local part offline,

$$
\min_{\bar{x}\in\{0,1\}^{k}}\ \big[-E(\bar{x}),\ C(\bar{x}),\ R(\bar{x}),\ P(\bar{x})\big]^{\top}\quad\text{subject to}\quad \sum_{i=1}^{k}x_i<c .
$$

Effective coverage is monotone and submodular: a sensor adds less coverage the more sensors the suite already has. Greedy enumeration therefore builds an approximate Pareto front while the other three objectives are relaxed as soft constraints. For a Clearpath Husky and a library of thirteen sensors, the stage evaluates 4,095 feasible designs among $$2^{13}=8192$$ subsets and sends seven to the data-driven stage.

<figure class="rx-fig" data-rx="design-funnel">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Model-based optimization.</strong> Thirteen sensors give 8,192 candidate suites, and seven go on to the data-driven stage.</figcaption>
</figure>

The data-driven evaluation stage mounts each surviving suite on the robot's ROS autonomy stack and runs navigation trials in Gazebo. Suites that do well on the model-based metrics do not all stand the test of the runs: three of the seven needed a human intervention on two of three goals.

A multi-attribute value function ranks the seven on the four model-based and the three measured metrics together, each normalised and weighted by stakeholder preference. Under the weights of our study it recommends design 4234: a 3D lidar, a 2D laser, a depth camera and an RGB camera.

<figure class="rx-fig" data-rx="mavf-weights">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The recommendation and its weights.</strong> Under the study's weights design 4234 is recommended, with a value of 0.70.</figcaption>
</figure>

TRADES-X carries the two stages forward in IDDMBSE. Requirements are partitioned a priori into model-based and data-driven classes, by whether satisfaction can be checked offline or only through experiment, which fixes what the first stage proves and what the second must measure. The metrics are differentiated with respect to the design parameters by automatic differentiation, which ranks the requirements by sensitivity. The campaign at the top of the page is its released case study.

## ROS 2 in SysML v2

<p class="rx-paper"><strong>Under review, 2026.</strong> <a href="https://arxiv.org/abs/2610.33362">arXiv:2610.33362</a> · <a href="https://github.com/SEIL-ISR/ros2-sysmlv2">library</a></p>

Binding a SysML v1 model to a live stack meant coercing it through Magic Model Analyst and a SysML-to-MATLAB bridge. SysML v2 is textual and exposes the model through an API, so programs can read it and it can sit under version control. But systems engineers who model a ROS 2 robot in SysML v2 must first model ROS 2 itself: its nodes, communication endpoints, message types, lifecycle states, quality-of-service policies and coordinate frames have no ready definitions in the language.

`ros2-sysmlv2` is a native SysML v2 domain library that supplies them, in seventeen packages organized in Primitives, Infrastructure and Application layers.

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/mbse/media/ros2-library-layers.svg' | relative_url }}" width="1211" height="838" loading="lazy" alt="Three bands of packages. Application: archetypes and nav2. Infrastructure: deployment, lifecycle, comm, tf2 and params. Primitives: foundation and nine message packages, among them geometry_msgs, sensor_msgs and nav_msgs. Arrows show the imports, which run within a layer or toward a lower one.">
  <figcaption><strong>The library in three layers.</strong> Seventeen packages, with the imports between them as declared in the package sources.</figcaption>
</figure>

Message types become `item def`s, node roles `part def`s, communication endpoints `port def`s, bindings between endpoints `interface def`s, and transforms between frames `connection def`s. We check the declarations for parity with the ROS 2 Jazzy sources.

<figure class="rx-fig" data-rx="ros2-vocabulary">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>ROS 2 written in SysML v2.</strong> The library models 88 of the 120 message types of eight ROS 2 packages and agrees with the sources on all 311 fields compared.</figcaption>
</figure>

A robot model imports the library and specializes its definitions to declare its nodes, ports, connections, frames and parameters, and remains an ordinary SysML v2 model that can hold mechanical parts, requirements, behaviour and allocation. Because every ROS 2 element of such a model specializes a library definition, a tool can select those elements by type. With $$U$$ the usages of a model, $$T(x)$$ the types of a usage $$x$$, and $$R$$ the fourteen library definitions that head the kinds a ROS 2 consumer reads, the projection is

$$
\pi_{\mathrm{ROS2}}(U)=\{\,x\in U:\ \exists\,t\in T(x),\ \exists\,r\in R,\ t\preceq r\,\},
$$

where $$\preceq$$ is specialization. It is the largest set of usages with a library type, closed under ownership and connection ends, and independent of the order in which a tool reads the model.

<figure class="rx-fig" data-rx="select-by-type">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Selection by type.</strong> The ROS 2 elements of a model are the usages whose types specialize a library definition.</figcaption>
</figure>

### The round trip

A ROS 2 package is generated from the selection, with its topic endpoints, parameters and lifecycle in place. Each node has a base file that is rewritten on every run and a derived file that is written once and belongs to the developer, so a change to the model's interfaces reaches the code at the next run while the developer's algorithms stay in place. A monitor generated with the package compares the running ROS 2 graph with the same selection every five seconds and publishes its findings as diagnostics.

We generated a ground robot from a model built on the library alone, eleven nodes joined by eleven topic connections, and then changed only the developer-owned file of its lidar driver. The monitor reported each of the three departures from its first cycle.

<figure class="rx-fig" data-rx="round-trip">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Conformance of the running graph.</strong> The generated monitor reported each of the three departures we introduced, with the node and the topic named.</figcaption>
</figure>

## A differentiable twin from the architecture model

<p class="rx-paper"><strong>Under review, 2026.</strong> Robot architecture as analysis: differentiable digital twins and architecture-driven design space exploration from SysML v2 models.</p>

The analysis half of the model-based promise is still met by hand: trade studies run in tools disconnected from the architecture, on parameter tables copied out of the model and results copied back.

In the second version of TRADES-X we give a SysML v2 architecture model a differential semantics. A second domain library names the elements of a physics scene, its bodies, joints, sensor models and actuation limits, and a second projection selects them. From that selection we generate a differentiable digital twin: one JAX program on MJX, the JAX implementation of the MuJoCo physics engine, whose parameters correspond to the model's declared attributes by construction.

Design variables are ordinary attributes of the model, marked with their bounds. A binding $$\beta:\Theta\to\Pi$$ from the design space into the twin's parameter arrays comes with a binding table, emitted alongside the scene: a list of triples $$(a_i,\ \pi_i,\ \mathrm{unit}_i)$$ naming, for each design variable $$a_i$$, the slot $$\pi_i$$ it drives and the unit of the transfer. We validate the table for faithfulness: every design variable drives exactly one slot, the dimensions agree, and the value written reads back.

<figure class="rx-fig" data-rx="attribute-to-slot">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The binding of a design variable.</strong> Each design variable of the model drives one named slot of the twin.</figcaption>
</figure>

We prove that a software engineer's private edit never changes the generated physics scene and a control engineer's private edit never changes the generated ROS 2 package, and we characterize exactly the edits that reach both.

The architecture itself maps to a tree of arrays with the model's own shape: each part definition becomes a module, each real-valued attribute a leaf visible to differentiation, and each integer, Boolean or categorical attribute a static field. The gradient of a mission metric carries the same shape, so every sensitivity is addressed by the model's own path.

<figure class="rx-fig" data-rx="pytree-image">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The pytree image.</strong> A sensitivity comes back at the path of the attribute it belongs to.</figcaption>
</figure>

We record the health of every gradient rather than trust it: each design coordinate carries the estimand its derivative represents and the variance of its per-draw derivatives, and a coordinate degraded by contact or by a long unrolled horizon is given a smoothed metric for the whole study.

A trade study is written in the model as a SysML v2 analysis case, whose subject is the set of design alternatives and whose objectives are requirement margins the model already declares. The standard trade-study library returns a single winner, so we add a population-valued study whose result is the Pareto set. A staged search screens the variables, optimizes the continuous ones by gradient, searches the discrete ones with multi-objective Bayesian optimization, and confirms the leading candidates in a reference rollout in MuJoCo's C engine. Results return to the model as annotations, not mutations.

<figure class="rx-fig" data-rx="pareto-study">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>A trade study as an analysis case.</strong> The analysis case names what is analysed, what must hold and the Pareto set that comes back.</figcaption>
</figure>

The first study, in progress, is the capability-driven design of a Spot-class quadruped's body under two mission requirements. One typed architecture graph then carries three semantics: an operational one, the generated ROS 2 system; a differential one, the twin; and a logical one, its requirements read as assume/guarantee contracts, the subject of the [contract-based design]({{ '/research/contract-based-design/' | relative_url }}) page.

## Papers and code

- S. S. Damera, P. Kumar, J. S. Baras. *Integrated data-driven and model-based trade-off analysis of sensor suite system for autonomous ground vehicle navigation.* ISSE 2024. [doi:10.1109/isse63315.2024.10741117](https://doi.org/10.1109/isse63315.2024.10741117).
- J. S. Baras, S. S. Damera, R. Matheu, C. Enwerem, M. S. Praveen Kumar. *IDDMBSE: Integrating data-driven and model-based systems engineering for trusted autonomous cyber-physical systems.* ISSE 2026. [arXiv:2606.06727](https://arxiv.org/abs/2606.06727). Code: [SEIL-ISR/IDDMBSE](https://github.com/SEIL-ISR/IDDMBSE).
- S. S. Damera, J. S. Baras. *A SysML v2 domain library for ROS2 robot architectures.* Under review, 2026. [arXiv:2610.33362](https://arxiv.org/abs/2610.33362). Library: [SEIL-ISR/ros2-sysmlv2](https://github.com/SEIL-ISR/ros2-sysmlv2).
- S. S. Damera, J. S. Baras. *Robot architecture as analysis: Differentiable digital twins and architecture-driven design space exploration from SysML v2 models.* Under review, 2026.

<script type="module" data-rx-area="mbse" src="{{ '/assets/research/common/js/main.js' | relative_url }}"></script>
