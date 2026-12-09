---
layout: page
title: SparseMax-∂STL
description: Sound, Sparse Smoothing of Signal Temporal Logic for Trajectory Optimization and Model Predictive Control
meta_description: "A guided account of sparsemax robustness for signal temporal logic: a sound lower bound of the exact robustness whose gradient weight on violating samples is independent of the horizon, and the sparse Jacobians and Hessians it gives a model predictive controller."
importance: 2
listed: true
papers: "arXiv 2610.23837 · arXiv 2611.29346"
toc:
  sidebar: left
---

<link rel="stylesheet" href="{{ '/assets/research/common/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/research/sparsemax-stl/css/sparsemax.css' | relative_url }}">
{% for f in site.static_files %}{% if f.path contains '/assets/research/sparsemax-stl/css/' and f.name != 'sparsemax.css' %}<link rel="stylesheet" href="{{ f.path | relative_url }}">
{% endif %}{% endfor %}

<figure class="rx-fig rx-hero" data-rx="handoff-loop">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Re-planning after a hold-up.</strong> All 33 until constraints hold on the executed motion, with a smallest robustness of 0.28 against −0.41 on the plan that ignores the hold-up.</figcaption>
</figure>

Two arms of a dual-arm manipulator pass through a shared hand-off zone. The zone is divided into cells, only one arm may occupy a cell at a time, and each arm visits the cells on a schedule and must reach waypoints on time. The specification is a conjunction of one until per scheduled visit, which keeps the other arm out of the cell until the visitor has left it, and one eventually per waypoint.

A model predictive controller enforces the specification. At every control period it solves a nonlinear program over the coming time steps, subject to the dynamics and to a smoothed robustness of every conjunct at or above a margin. In this run one arm is held up, its schedule moves with it, and the controller re-plans every 0.5 s over a horizon of 2 s from the simulated state of a rigid-body simulation of both arms. All 33 until constraints and all 21 reach constraints hold in exact semantics on the executed motion, with a smallest until robustness of 0.28 against −0.41 on the motion that ignores the hold-up, and the arms stay at least 38 mm apart.

Every control period after the first takes 0.09 to 0.47 s with the sparsemax robustness and the sparse derivatives described here. The solve alone of the sound log-sum-exp in CasADi and IPOPT takes 0.49 to 1.45 s.

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/dual-arm-overview.jpg' | relative_url }}" width="1400" height="933" loading="lazy" alt="A rendered dual-arm robot with two hands reaching over a table. Five overlapping rings on a board below mark the cells of the hand-off zone, and a blue and an orange line trace the paths of the two hands.">
  <figcaption><strong>The hand-off zone.</strong> The right arm is inside cell 3 while the left arm stays out of it.</figcaption>
</figure>

## Smooth robustness a solver can trust

A gradient-based solver that enforces a Signal Temporal Logic (STL) specification does not evaluate the specification itself. STL assigns a trajectory a scalar robustness, a nesting of minima and maxima over predicates and time samples whose sign determines satisfaction. The nesting is nonsmooth, so the solver differentiates a smooth surrogate of every extremum and accepts a trajectory as feasible when the surrogate is nonnegative. The surrogate therefore decides which trajectories the solver accepts and how its gradient is allocated among the time samples.

In safety-critical trajectory optimization the surrogate needs two properties. It must be sound: nonnegative only on trajectories that satisfy the specification. And at each temporal operator, the weight of its gradient on the violating samples must stay bounded away from zero, however long the horizon. The approximations in use, the log-sum-exp, its sound variant and the generalized-mean robustness, do not have both. SparseMax-∂STL replaces every extremum by a lower approximation whose gradient is a sparsemax projection, and the robustness built from them has both. The same exact zeros then make the derivatives of a planning program sparse, which a second paper turns into interior-point solves up to 27 times faster.

<ol class="rx-thread">
  <li><a href="#sparsemax-lower-extrema"><span class="rx-thread-n">1</span><span><strong>Sound robustness with horizon-independent gradient allocation.</strong> Lower approximations of the minimum and the maximum whose gradients are sparsemax projections: a lower bound of the exact robustness with an error known before optimization, and a gradient weight on the violating samples that does not depend on the horizon.</span></a></li>
  <li><a href="#sparse-derivatives-from-the-specification"><span class="rx-thread-n">2</span><span><strong>Specification-aware sparse differentiation.</strong> The sparsity pattern that the dynamics and the specification prescribe, its restriction to the sparsemax supports at the current trajectory, and the exact sparse Hessian that brings a re-planning solve to three updates.</span></a></li>
</ol>

## Robustness as nested extrema

A specification in negation normal form is built from predicates with the Boolean operators and the temporal operators always, eventually and until over windows of sample offsets. Its robustness at sample $$t$$ is the minimum over the operands for a conjunction and over the window for an always, the maximum for a disjunction and an eventually, and for the until

$$
\rho^{\phi\,\mathbf U_I\,\psi}_t=\max_{j\in I}\ \min\Bigl\lbrace\rho^{\psi}_{t+j},\ \min_{0\le i\le j}\rho^{\phi}_{t+i}\Bigr\rbrace .
$$

Each sample $$j$$ of the window is a witness. It requires $$\psi$$ at $$t+j$$ and $$\phi$$ at every sample from $$t$$ through $$t+j$$. Unrolled over the samples, a specification is a finite acyclic graph whose leaves are predicate values and whose internal nodes are minima and maxima. A trajectory satisfies the specification when the value at the root is nonnegative.

<figure class="rx-fig" data-rx="until-node">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Witnesses of an until node.</strong> On the trajectory that cuts 0.02 into the zone, sparsemax puts the whole weight on the samples in the zone.</figcaption>
</figure>

## Sparsemax lower extrema

<p class="rx-paper"><strong>Paper 1.</strong> S. S. Damera, R. Matheu, J. S. Baras, C. Belta. <em>SparseMax-∂STL: Sound robustness with horizon-independent gradient allocation for temporal logic trajectory optimization.</em> <a href="https://arxiv.org/abs/2610.23837">arXiv:2610.23837</a>.</p>

For $$z\in\mathbb R^m$$ and $$\gamma>0$$, the quadratically regularized maximum over the probability simplex $$\mathcal S_m$$ and its gradient are

$$
M_\gamma(z)=\max_{p\in\mathcal S_m}\Bigl(p^\top z-\tfrac{\gamma}{2}\lVert p\rVert_2^2\Bigr),\qquad
\nabla M_\gamma(z)=p_\gamma(z)=\Pi_{\mathcal S_m}(z/\gamma),
$$

the Euclidean projection onto the simplex, which is the sparsemax map. Its optimality conditions are

$$
p_{\gamma,i}(z)=\frac{(z_i-\theta)_+}{\gamma},\qquad \sum_{i=1}^{m}(z_i-\theta)_+=\gamma ,
$$

so every entry at or below the threshold $$\theta$$ receives a derivative of exactly zero. Shifting $$M_\gamma$$ by two constants gives lower approximations of both extrema,

$$
Q^+_\gamma(z)=M_\gamma(z)+\frac{\gamma}{2m},\qquad Q^-_\gamma(z)=-M_\gamma(-z)-\frac{\gamma}{2}.
$$

Each lies at most $$\varepsilon$$ below its extremum when $$\gamma=2\varepsilon/(1-1/m)$$.

<figure class="rx-fig" data-rx="simplex-weights">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Weights on the simplex.</strong> Sparsemax puts the whole weight on the three samples in the zone, where the sound LSE leaves 0.13 on the waiting samples and the GMR weights sum to 0.90.</figcaption>
</figure>

### A lower bound with a budget known before optimization

Both operators are continuously differentiable and nondecreasing in every entry, and each lies below its exact extremum by at most the band $$b_m(\gamma)=\tfrac{\gamma}{2}(1-1/m)$$:

$$
0\le\max_i z_i-Q^+_\gamma(z)\le b_m(\gamma),\qquad 0\le\min_i z_i-Q^-_\gamma(z)\le b_m(\gamma).
$$

The band is independent of $$z$$ and is at most $$\gamma/2$$ for any number of samples.


Replace the extremum at every internal node $$v$$ of the evaluation graph by its operator with $$m_v$$ children and parameter $$\gamma_v$$. With the budget $$B_v=b_{m_v}(\gamma_v)+\max_{u\in\mathrm{ch}(v)}B_u$$, every node satisfies

$$
0\le\rho_v-\widetilde\rho_v\le B_v ,
$$

and at the root the budget is the largest sum of bands along a root-to-leaf path. The smoothed robustness is a lower bound of the exact one, so it is sound, and a margin on it is a margin on the exact robustness. The budget is fixed by the graph and the parameters before any trajectory is evaluated. An until node is one maximum over its witnesses whose children are minima, so it adds two bands to a path for any window length.

### Where the log-sum-exp flips the sign

The log-sum-exp maximum $$\overline L_\beta(z)=\beta^{-1}\log\sum_i e^{\beta z_i}$$ lies above the maximum, by $$\log n/\beta$$ or more when $$n$$ entries attain it. An until operator produces such ties. When the deepest violation of $$\phi$$ precedes the window and $$\psi$$ holds through it, every witness attains the exact value $$-\delta$$, and the smoothed value $$\widehat\rho$$ of the node satisfies

$$
\widehat\rho\ \ge\ -\delta-e+\frac{\log n}{\beta}
$$

with $$e$$ the error of the inner minima. At $$\beta=\log\lvert I\rvert/\varepsilon$$ the log-sum-exp reports the violated node as satisfied whenever $$\delta+e<\varepsilon\log n/\log\lvert I\rvert$$. The sparsemax lower extrema give it a negative value.

<figure class="rx-fig" data-rx="sign-flip">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Sign flip at until.</strong> With 21 tied witnesses the plain LSE reports a violation of depth 0.015 as satisfied.</figcaption>
</figure>

### Gradient weight that does not decay with the horizon

Soundness alone is available from the log-sum-exp as well: subtracting its worst-case excess gives the sound log-sum-exp $$L_\beta(z)=\overline L_\beta(z)-\log m/\beta$$, whose gradient is the softmax of $$\beta z$$ and is positive on every entry. To compare the two families at one node they receive the same worst-case error $$\varepsilon$$,

$$
\beta=\frac{\log m}{\varepsilon},\qquad\gamma=\frac{2\varepsilon}{1-1/m}.
$$

Let a node have $$k$$ extreme children and $$N$$ other children a gap $$\Delta$$ away from them, $$m=k+N$$. Both smoothed values lie within $$\varepsilon$$ below the exact extremum for every $$k$$, $$N$$ and $$\Delta$$.

<figure class="rx-fig" data-rx="error-band">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Inside the error band.</strong> Sparsemax and the sound LSE lie at most ε below the exact extremum for every number of children.</figcaption>
</figure>

The weights of the two operators on the $$k$$ children are

$$
W_L=\frac{k}{k+Ne^{-\beta\Delta}},\qquad W_Q=\min\Bigl\lbrace 1,\ \frac{k}{m}+\frac{kN\Delta}{m\gamma}\Bigr\rbrace ,
$$

and $$W_Q=1$$ if and only if $$\Delta\ge\gamma/k$$. For every $$N$$ and all values of the children, $$W_Q\ge\min\lbrace 1,\,k\Delta/\gamma\rbrace$$, which at equal error is at least $$\min\lbrace 1,\,k\Delta/(4\varepsilon)\rbrace$$. The weight of the sound log-sum-exp tends to zero as $$N$$ grows when $$\Delta<\varepsilon$$, decaying as $$N^{-(1-\Delta/\varepsilon)}$$.

<figure class="rx-fig" data-rx="allocation">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Weight at equal error.</strong> The sparsemax weight on the k entries is at least min{1, kΔ/γ} at every N.</figcaption>
</figure>

The inner minimum of an until node runs over every sample of the prefix. A trajectory that violates $$\phi$$ at $$k$$ samples and then keeps it a gap $$\Delta$$ above the violation for $$N$$ samples gives the node exactly this structure, with $$N$$ growing by one per sampling period of the wait. Through the chain rule the controls receive $$\sum_i p_{\gamma,i}\nabla_U z_i$$, so the waiting samples contribute nothing under sparsemax once $$\Delta\ge\gamma/k$$ and almost everything under the sound log-sum-exp.

<figure class="rx-fig" data-rx="horizon-drain">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The wait drains the weight.</strong> Sparsemax keeps a weight of 1.000 on the samples inside the zone at every horizon.</figcaption>
</figure>

## Planar unicycle

A unicycle must stay out of Red until it is in Green within a window of 2 s, then reach Blue and stay there for 2 s, never enter the Obstacle, and stay in the workspace:

$$
\phi=(\neg\mathrm{Red}\ \mathbf U_{I_1}\,\mathrm{Green})\ \wedge\ \mathbf F_{I_2}\mathbf G_{[0,2]}\mathrm{Blue}\ \wedge\ \mathbf G\,\neg\mathrm{Obstacle}\ \wedge\ \mathbf G\,\mathrm{Boundary}.
$$

The initial trajectory cuts 0.015 m into Red and then waits beside it until the window opens. The unicycle is in Green through the whole window, so all 21 witnesses tie and the plain log-sum-exp is positive on it. Minimizing the control effort subject to each smoothed robustness, the constraint on the plain log-sum-exp returns a trajectory that cuts 0.058 m into Red. The sound log-sum-exp and sparsemax keep the unicycle 0.045 and 0.087 m outside, and with a required margin of 0.2 m only these two lower bounds return a trajectory that meets it.

<figure class="rx-fig" data-rx="unicycle-returned">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Returned trajectories.</strong> At c = 0 the plain LSE cuts 0.058 m into Red, while the sound LSE and sparsemax stay 0.045 and 0.087 m outside.</figcaption>
</figure>

As the wait beside Red grows from 3 to 130 s, the weight of sparsemax on the samples inside Red stays 1.000, and that of the log-sum-exp falls from 0.68 to 0.19.

<figure class="rx-fig" data-rx="unicycle-weights">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Weight inside Red.</strong> The weight of sparsemax on the violating samples is independent of the wait.</figcaption>
</figure>

## A manipulator beside a person

A simulated seven-joint Franka Panda manipulator under torque control shares a table with a person. It picks a part outside a zone reserved for the person's reach and hands it over inside the zone. With a horizon $$H$$, a pick window $$[w,w+1]$$ and a handover window $$I_{\mathrm h}$$, the specification is

$$
\phi=\mathbf G_{[0,H]}\bigwedge_{\ell,s}\mathrm{sep}_{\ell s}\ \wedge\ \mathbf G_{[0,H]}\bigwedge_{\ell}\Bigl(\bigwedge_{s}\mathrm{slow}_{\ell s}\vee\mathrm{speed}_\ell\Bigr)\ \wedge\ \bigl(\mathrm{clear}\ \mathbf U_{[w,w+1]}\ \mathrm{pick}\bigr)\ \wedge\ \mathbf F_{I_{\mathrm h}}\mathbf G_{[0,0.8]}\mathrm{hand},
$$

where sep and slow bound the separation of the manipulator from the person, speed bounds its speed near the person, clear is the distance of the end effector from the zone, and pick and hand are tolerances about two poses.

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/panda-person-frames.jpg' | relative_url }}" width="1600" height="195" loading="lazy" alt="Five frames of a robot arm at a table beside a person, with a green dome marking the zone: the initial state, the end effector deepest in the zone at 1.5 seconds, the wait at 4 seconds with the person's arm reaching toward the zone, the pick window at 7.72 seconds, and the arm at the handover target inside the zone at 9.3 seconds.">
  <figcaption><strong>A violating initial trajectory.</strong> The end effector is inside the zone for 0.3 s and then waits at the pick pose.</figcaption>
</figure>

<figure class="rx-fig" data-rx="manipulator-monitor">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The until conjunct at H = 10 s.</strong> Sparsemax places weight 1.000 on the samples inside the zone, and the plain LSE reports +0.023 on a conjunct whose exact robustness is −0.05.</figcaption>
</figure>

On the initial trajectories the end effector overshoots into the zone on its way to the pick pose and the manipulator then waits at that pose until the pick window closes. The end effector is inside the zone at 18 or 19 samples, and the wait holds 287 to 3787 samples as the horizon grows from 10 to 80 s. All 51 witnesses tie, and the plain log-sum-exp reports +0.023 on a conjunct whose exact robustness is −0.05. The weight of sparsemax on the samples inside the zone is 1.000 at every horizon, while that of the sound log-sum-exp falls from 0.216 to 0.036. The chain rule carries these weights to the torques: the part of the torque gradient that passes through the samples inside the zone has the same norm at 10 and 80 s under sparsemax and falls by a factor of 5.4 under the log-sum-exp.

<figure class="rx-fig" data-rx="manipulator-weights">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Weight against the horizon.</strong> Sparsemax keeps a weight of 1.000 on the samples inside the zone from 10 to 80 s, while that of the log-sum-exp falls from 0.216 to 0.036.</figcaption>
</figure>

Optimizing the torques from the violating initial trajectories at 16 pick and handover locations, the first exactly satisfying trajectory comes at update 1 or 2 under sparsemax at every horizon, and after 4.5 to 19.5 updates, growing with the horizon, under the sound log-sum-exp. After 100 updates at a horizon of 40 s, sparsemax keeps a median exact robustness of 0.172 as a margin.

<figure class="rx-fig" data-rx="first-update">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Updates to a satisfying trajectory.</strong> Sparsemax reaches the first exactly satisfying trajectory at update 1 or 2 at every horizon.</figcaption>
</figure>

## Sparse derivatives from the specification

<p class="rx-paper"><strong>Paper 2.</strong> S. S. Damera, R. Matheu, J. S. Baras, C. Belta. <em>Specification-aware sparse differentiation: Planning under signal temporal logic with sparsemax robustness.</em> <a href="https://arxiv.org/abs/2611.29346">arXiv:2611.29346</a>.</p>

Optimal control under an STL specification solves a nonlinear program whose constraints are the dynamics and one smoothed robustness per conjunct. An interior-point solver needs the constraint Jacobian at every update and, for exact second-order steps, the Hessian of the Lagrangian. Automatic differentiation without knowledge of sparsity computes both in full: at 400 time steps of the dual-arm task that is 11,222 reverse products and 16,800 Hessian-vector products at every update.

### The pattern a specification prescribes

Most entries of these matrices are zero for reasons known before any derivative is evaluated. A defect constraint of the dynamics reads two consecutive time steps, and a conjunct reads the time steps inside the windows of its temporal operators and, at each of them, only the coordinates on which its predicates depend. With $$\mathcal D_\ell$$ the columns that leaf $$\ell$$ reads and $$S_{v,t}(w)$$ the support of node $$(v,t)$$ at the decision vector $$w$$, the static and the active sets of a node are

$$
\mathcal D_{v,t}=\bigcup_{c\in\mathcal C(v,t)}\mathcal D_c,\qquad
\mathcal A_{v,t}(w)=\bigcup_{c\in S_{v,t}(w)}\mathcal A_c(w),
$$

and the gradient of every node lies inside both: $$\operatorname{supp}\nabla_w y_{v,t}(w)\subseteq\mathcal A_{v,t}(w)\subseteq\mathcal D_{v,t}$$. The static sets give the prescribed pattern, which a coloring turns into a few compressed derivative products. The active sets give the supports' pattern at the current trajectory.

<figure class="rx-fig" data-rx="pattern-example">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Static and active patterns.</strong> The supports keep four of the root row's seven columns, and the three rows take two reverse products instead of three.</figcaption>
</figure>

Structural detection, as in CasADi, propagates dependencies through the operations of a program and returns the prescribed pattern for sparsemax exactly as it does for the log-sum-exp. The zeros of sparsemax depend on the point. The method reads the supports in one evaluation of the constraints, builds the supports' pattern, and reuses it at the next point when a margin test confirms that it still holds: strict gaps $$\eta_v$$ between the child values and the threshold, with Lipschitz bounds $$L_v$$ of the node inputs, preserve every support, the pattern and a cached coloring within the radius $$\min_v \eta_v/(2L_v)$$.

### A Hessian confined to the supports

On a region of trajectories where every node keeps its support $$S_v$$ of size $$k_v$$, a sparsemax node is a quadratic polynomial of its children with the Hessian

$$
H_v=\frac{s_v}{\gamma_v}\Bigl(\operatorname{Diag}(\mathbf 1_{S_v})-\frac{\mathbf 1_{S_v}\mathbf 1_{S_v}^\top}{k_v}\Bigr),
$$

zero outside $$S_v\times S_v$$, while the Hessian of a log-sum-exp node is nonzero on all of its children. The Hessian of a sparsemax constraint in the states is therefore supported on the square of its active Jacobian row, $$\mathcal A_r\times\mathcal A_r$$, where that of a log-sum-exp constraint fills the whole window clique $$\mathcal D_r\times\mathcal D_r$$. Where a support changes, the Hessian jumps by a matrix of rank at most one, and Newton's method with the Hessian of each point's own supports converges superlinearly to a solution for any number of children at their thresholds.

<figure class="rx-fig" data-rx="support-hessian">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Hessian on the support.</strong> A sparsemax node couples only the samples of its support, where the log-sum-exp couples the whole window.</figcaption>
</figure>

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/hessian-patterns-five-stations.png' | relative_url }}" width="1467" height="468" loading="lazy" alt="Three square sparsity patterns of the Hessian of the Lagrangian over 400 time steps and a magnified corner. Dense automatic differentiation fills the whole triangle with 16,800 products. The prescribed pattern is a staircase of five blocks with 2,944,298 entries and 1,204 products. The supports' pattern is a thin band on the diagonal with 27,363 entries and 63 products.">
  <figcaption><strong>Hessian of the Lagrangian, five-cell zone.</strong> The supports reduce 1,204 Hessian-vector products to 63.</figcaption>
</figure>

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/jacobian-patterns-ring.png' | relative_url }}" width="1385" height="647" loading="lazy" alt="Two sparsity patterns of the constraint Jacobian on the 64-cell circle with 200 time steps, for the right and the left arm. The prescribed pattern has wide bands across the until windows, 146,398 entries and 95 products. The supports' pattern has thin diagonal traces, 7,392 entries and 13 products.">
  <figcaption><strong>Constraint Jacobian, 64-cell circle.</strong> The supports reduce 95 derivative products to 13.</figcaption>
</figure>

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/three-smoothings-circle.png' | relative_url }}" width="1500" height="800" loading="lazy" alt="The rows of the constraint Jacobian on the 64-cell circle under three smoothings, with the prescribed pattern in grey and the entries above a threshold in black. Under the sound log-sum-exp 13,177 of 34,881 entries are above the threshold and none is exactly zero. Under the generalized-mean robustness 23,086 are nonzero. Under sparsemax 2,072 are nonzero and 32,809 are exactly zero.">
  <figcaption><strong>One pattern, three smoothings.</strong> Of 34,881 prescribed entries, sparsemax leaves 2,072 nonzero and 32,809 exactly zero.</figcaption>
</figure>

### Derivative products and solve times

On the five-cell zone the prescribed Hessian pattern is a staircase of blocks spanned by the until windows, and the supports leave a narrow band: the Hessian-vector products fall from 1,204 to 63, a factor of 19. On the 64-cell circle, where many until windows overlap, the Jacobian products fall from 102 to 13.

<figure class="rx-fig" data-rx="products-horizon">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Products against the horizon.</strong> On the five-cell zone the supports cut the Hessian-vector products from 1,204 to 63, a factor of 19.</figcaption>
</figure>

With exact Hessians on the supports' structure, a solve from the previous control period's solution takes 3 updates of the iterate, where IPOPT's quasi-Newton approximation needs 67 to 144. The solve is 6.4 to 27 times shorter than that of the sound log-sum-exp in CasADi with IPOPT, and the factor is 4.6 to 22.5 on the CPU of a Jetson AGX Orin.

<figure class="rx-fig" data-rx="solve-times">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Single solves.</strong> From the previous control period's solution our solve takes 3 updates and is 6.4 to 27 times shorter than the baseline's shorter one.</figcaption>
</figure>

### Re-planning inside the control period

Re-planning every 0.5 s over a horizon of 2 s after a hold-up, the whole control period takes 0.11 to 0.40 s and lies inside the control period in every one of the ten periods after the first solve. The baseline's solve alone takes 0.46 to 1.35 s. Over a horizon of 4 s the medians are 0.36 s against 6.0 s, and over 8 s they are 0.55 s against 14.06 s.

<figure class="rx-fig" data-rx="replanning">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Re-planning after a hold-up.</strong> In closed loop every control period after the first takes 0.09 to 0.47 s, inside the control period of 0.5 s.</figcaption>
</figure>

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/hold-up-strip.jpg' | relative_url }}" width="1600" height="347" loading="lazy" alt="Five rendered frames of the two arms over the board of cells between 5.02 and 5.62 seconds. The right hand, followed by a blue path, moves out of cell 3, and the left hand, followed by an orange path, moves into it afterwards.">
  <figcaption><strong>One hand-off in closed loop.</strong> The right hand leaves cell 3 before the left hand enters it.</figcaption>
</figure>

On a circle of 64 cells, where each arm passes every cell once per turn half a turn behind the other, the same loop starts after a hold-up of 38 samples. All 225 until constraints and all 15 reach constraints decided during the run hold in exact semantics on the executed motion, the until constraints with a smallest robustness of 0.25 against −0.22 on the motion that ignores the hold-up, and every control period after the first is 1.7 to 3.1 times shorter than the baseline's solve alone.

<figure class="rx-fig rx-plate">
  <img src="{{ '/assets/research/sparsemax-stl/media/circle-closed-loop.jpg' | relative_url }}" width="1600" height="423" loading="lazy" alt="Three rendered views of the two arms above a circle of 64 small cells: every cell as an outline at 4.82 seconds, and one cell's hand-off from two viewpoints, where the right hand leaves the cell before the left hand enters it.">
  <figcaption><strong>The 64-cell circle in closed loop.</strong></figcaption>
</figure>

## Papers and code

- S. S. Damera, R. Matheu, J. S. Baras, C. Belta. *SparseMax-∂STL: Sound robustness with horizon-independent gradient allocation for temporal logic trajectory optimization.* 2026. [arXiv:2610.23837](https://arxiv.org/abs/2610.23837)
- S. S. Damera, R. Matheu, J. S. Baras, C. Belta. *Specification-aware sparse differentiation: Planning under signal temporal logic with sparsemax robustness.* 2026. [arXiv:2611.29346](https://arxiv.org/abs/2611.29346)
- Code for both papers: [github.com/sdamera95/SparseMax-dSTL](https://github.com/sdamera95/SparseMax-dSTL)

<script type="module" data-rx-area="sparsemax-stl" src="{{ '/assets/research/common/js/main.js' | relative_url }}"></script>
