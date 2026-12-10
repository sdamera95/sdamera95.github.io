---
layout: page
title: Secure FHE Control for Multi-Agent Systems
description: Coupling FHE Dynamics to the Control Dynamics of the Networked Plant
meta_description: "Encrypted multi-agent control with fully homomorphic encryption: a closed-loop bound that ties the CKKS cryptosystem to the networked plant, a co-design rule for both, key lifetime from the loop's H2 norm, and a re-keying game against persistent threats."
importance: 5
listed: true
papers: "arXiv 2606.07375 · arXiv 2607.12742"
idea: "CKKS offers addition, multiplication and rotation on encrypted vectors, each at its own cost. We rebuild multi-agent estimation and control from these operations and design the loop jointly with the cryptosystem. A six-orbit satellite-train mission ran encrypted at 128-bit security within 1.01 m of exact arithmetic."
collaborators:
  - { name: "Maria Charitidou", key: charitidou }
  - { name: "Asim Zoulkarni", key: zoulkarni }
  - { name: "John S. Baras", key: baras }
card_image: /assets/research/secure-fhe-control/media/card-light.jpg
card_image_dark: /assets/research/secure-fhe-control/media/card-dark.jpg
card_image_alt: "A train of sixteen satellites 10.8 km apart above the Earth's limb."
toc:
  sidebar: left
---

<link rel="stylesheet" href="{{ '/assets/research/common/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/research/secure-fhe-control/css/fhe.css' | relative_url }}">
{% for f in site.static_files %}{% if f.path contains '/assets/research/secure-fhe-control/css/' and f.name != 'fhe.css' %}<link rel="stylesheet" href="{{ f.path | relative_url }}">
{% endif %}{% endfor %}

<p class="rx-byline">Collaborators: {% include research_collaborators.liquid people=page.collaborators %}</p>

A controller that runs in the cloud normally decrypts the measurements before it can use them, so whoever operates the cloud can read the state of every agent. Fully homomorphic encryption (FHE) removes that step. The agents encrypt their data, the cloud computes on the ciphertexts, and the key that decrypts the result stays with the agents.

We use CKKS, the FHE scheme for real-valued arithmetic. One ciphertext $$[\![a]\!]$$ encrypts a vector of $$N/2$$ real numbers, where $$N$$ is the ring dimension. The scheme has three operations, and each acts on all entries at once:

$$
\mathsf{Dec}\big([\![a]\!]\oplus[\![b]\!]\big)\approx a+b,\qquad
\mathsf{Dec}\big([\![a]\!]\otimes[\![b]\!]\big)\approx a\odot b,\qquad
\mathsf{Dec}\big(\mathrm{rot}_s[\![a]\!]\big)_j\approx a_{j+s}.
$$

<figure class="rx-fig" data-rx="fhe-operations">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>The operations of CKKS and their cost.</strong> Times are measured at a ring dimension of 131,072 with 39 levels.</figcaption>
</figure>

## The cost of computing on ciphertexts

A controller on ciphertexts can use these three operations and no others. Comparisons, divisions, square roots and branches on the data are unavailable, so every command must be a polynomial of the uploaded values. A rotation is the one way to move a value from one entry to another.

The operations also have a cost structure of their own. A ciphertext starts with a fixed number of levels $$L$$, and each product in a chain spends one. A ciphertext without levels has to be refreshed by bootstrapping before it can be multiplied again, which takes about ninety times as long as a product. More levels need a larger modulus, a larger modulus needs a larger ring dimension at the same security, and the ring dimension sets the time of every operation.

The quantity to minimize is therefore the depth, the longest chain of products from an input to an output. A polynomial of degree $$d$$ with encrypted coefficients has depth $$d$$ by Horner's rule and $$\lceil\log_2(d+1)\rceil$$ as a balanced tree of products. Work that runs in parallel over the agents adds no depth and shares the same operations, because one product acts on the whole vector. Recursion is expensive, because each step multiplies the result of the last.

## Rebuilding the control pipeline

Standard estimation and control algorithms rely on operations that CKKS lacks or makes expensive. A Kalman filter inverts a matrix in every cycle, a gravity model divides by a norm, a coordination law looks up neighbours by index, and the recursion over time multiplies the state again in every cycle of the mission. We rebuild each stage from the cost model.

<figure class="rx-fig" data-rx="pipeline-stages">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>One control cycle on ciphertexts.</strong> Costs are for sixteen satellites on a ring graph.</figcaption>
</figure>

The cost model also decides what the agents upload. Each agent uploads the command it applied, and the prediction uses that upload, so the retained estimate does not inherit the depth of the coordination law.

### Coordination over a graph

The agents have polynomial dynamics $$\dot{x}_i=f(x_i)+Bu_i$$ and coordinate through

$$
u_i(k)=K\big(r_i(k)-\hat{x}_i(k)\big)+\sum_{s\in\mathcal{S}}w_s\Big[\varphi\big(\delta_{i,s}(k)\big)+\varphi\big(\delta_{i,-s}(k)\big)\Big],
$$

where $$\delta_{i,s}$$ is the difference between the formation errors of agent $$i$$ and its neighbour $$s$$ places along, and $$\varphi$$ is an odd polynomial. The fleet is packed into one ciphertext with a block of entries per agent, so a rotation by $$s$$ blocks gives every agent its neighbour at offset $$s$$. The number of rotations depends on the number of offsets in $$\mathcal{S}$$, and on a ring it is the same for 16 and for 128 agents.

<figure class="rx-fig" data-rx="graph-rotations">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Neighbour coupling by rotations.</strong> The coordinator adds rotated copies of one ciphertext, and each agent decrypts the summed differences to its neighbours.</figcaption>
</figure>

### The refresh interval

For dynamics of degree $$d_f$$, a Heun step and the measurement update spend $$d_{\mathrm{ret}}=2\lceil\log_2(d_f+1)\rceil+1$$ levels of the retained estimate in each cycle, five for the satellites. The command needs three more, $$d_{\mathrm{cmd}}=8$$. With a refresh that itself uses $$L_{\mathrm{ref}}$$ levels, the refresh interval $$T$$ must satisfy

$$
T\,d_{\mathrm{ret}}+(d_{\mathrm{cmd}}-d_{\mathrm{ret}})\;\le\;L-L_{\mathrm{ref}} .
$$

<figure class="rx-fig" data-rx="refresh-interval">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Levels of the retained estimate over one refresh interval.</strong> A refresh returns 18 levels, enough for three cycles, and takes 44 s of a 65 s control period.</figcaption>
</figure>

The sequence of operations is independent of the data, so a tracing backend records and prices a pipeline before any ciphertext is created.

## Encrypted satellite-train mission

Sixteen satellites in low orbit close their spacing from 20 km to 10 km. The coordinator estimates their state, predicts their nonlinear relative motion and computes every command on ciphertexts at 128-bit security, for 524 control cycles of 65 s over six orbits.

<figure class="rx-fig" data-rx="train-mission">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Recorded mission.</strong> The encrypted loop stayed within 1.01 m of the loop in exact arithmetic, inside its certified radius of 1.91 m.</figcaption>
</figure>

## Coupling between the plant and the cryptosystem

The rebuilt loop contains two sets of dynamics. The ciphertext loses levels in every cycle and regains them at a refresh, which takes most of a control period and perturbs the estimate. Every decrypted command carries flooding noise, Gaussian noise of a mandated size that protects the key, and every decryption uses up part of the key's lifetime. The plant contracts these errors at a rate set by its controller, its specification limits them, and its coordination graph determines how strongly the formation responds to them. Neither system can be designed after the other.

<figure class="rx-fig" data-rx="coupling">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Quantities exchanged by the plant and the cryptosystem.</strong> The first two rows are from the satellite mission and the third from an escort of 196 agents.</figcaption>
</figure>

## Closed-loop error bound

Let $$d(k)$$ be the deviation of the encrypted loop from the same loop in exact arithmetic. The cryptosystem enters the plant's closed loop as an input:

$$
d(k+1)=J_k\,d(k)+B_k\,\zeta(k)+a(k)+\rho(k).
$$

Here $$J_k$$ is the Jacobian of the closed loop, $$\zeta(k)$$ the flooding noise added to every released command, $$a(k)$$ the arithmetic error together with the refresh error every $$T$$ cycles, and $$\rho(k)$$ is of second order in $$d$$. If the exact loop contracts at a rate $$\gamma<1$$ on a region, we prove that the encrypted loop stays in a tube around it for the whole mission, with probability at least $$1-\eta$$. On the satellite train the tube's radius is

$$
r^{\star}_{\mathrm{pos}}\;=\;\underbrace{r_{\mathrm{g}}}_{\text{flooding}}\;+\;\kappa_P\bigg(\underbrace{\frac{\bar{a}}{1-\gamma}}_{\text{arithmetic}}\;+\;\underbrace{\frac{\beta'}{1-\gamma^{T}}}_{\text{refresh}}\bigg).
$$

Each term is an error of the cryptosystem multiplied by a response of the plant. Every constant is derived from the agents, the graph and the encryption library's circuits. The flooding enters through the covariance of the loop's response to it, which gives 1.52 m where a bound taken cycle by cycle would give about 610 m.

<figure class="rx-fig" data-rx="noise-tube">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Response to the encryption errors.</strong> The closed loop holds the deviation inside the certified radius; without feedback the same errors keep growing.</figcaption>
</figure>

## The design rule

The bound can be inverted, and the constraints then run in a cycle. The tolerance and the target on the failure probability limit how often the estimate may be refreshed. A longer refresh interval needs more levels, and more levels need a larger ring dimension $$N$$ at the same security. That dimension sets the time of every operation and of the refresh, and the time sets the control period $$h$$. The period sets how much the plant contracts in one cycle and how large its error grows between commands, and both enter the tolerance again. With $$\Delta$$ the scale of the encoding,

$$
\begin{gathered}
T_{\min}(h,\Delta,N)\;\le\; T\;\le\; T_{\max}(L),\qquad N=N_{128}(\Delta,L),\\
h\;\ge\;(1+\mu)\max\big(t_1,\;t_T+t_{\mathrm{ref}}\big).
\end{gathered}
$$

A design is a fixed point of this cycle. Our algorithm goes through the library's scales and levels in the order of the period they allow. It returns the first configuration that closes the cycle, which has the least period, together with its guarantee, or else the constraint that binds.

<figure class="rx-fig" data-rx="design-rule">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Configurations in the order the rule tries them.</strong> For the ring at a tolerance of 50 m it returns the design of the recorded mission.</figcaption>
</figure>

With the same controller on every graph, the cryptographic parameters change with the graph. At a tolerance of 60 m the ring, the 2-nearest ring and the torus take a ring dimension of 65,536, a refresh every cycle and a 60 s period. The 4-nearest ring, the hypercube and the complete graph take 131,072, a refresh every fourth cycle and 75 s. On the ring the certificate also holds at 32, 64 and 128 agents.

## Key lifetime

The flooding protects the key. A CKKS decryption carries its encryption error, so an adversary who knows a released value $$z$$ gets from its ciphertext $$(c_0,c_1)$$ a noisy linear equation in the secret key $$s$$,

$$
c_1\,s=\Delta\,z+e-c_0 \pmod q .
$$

Flooding each release with Gaussian noise of standard deviation $$\sigma$$ hides the error $$e$$, and the key keeps $$\nu$$ bits of statistical security for

$$
Q(\sigma)=\frac{\sigma^2}{c_f\,2^{\nu}B^2}
$$

control cycles, where $$B$$ bounds the encryption error of a released value and $$c_f$$ is proportional to the number of values released per cycle. The agents decrypt a command in every cycle, so the number of releases under a key keeps growing. A refresh restores levels under the same key and leaves this number unchanged; re-keying resets it to zero.

How much flooding the loop tolerates is a property of the networked plant. For formation control with attraction gain $$\gamma$$ and consensus step $$\varepsilon$$ on a graph with Laplacian eigenvalues $$\mu_j$$,

$$
\lVert H\rVert_2^2=\sum_{j=2}^{M}\frac{1}{1-(1-\gamma-\varepsilon\mu_j)^2},\qquad
\sigma_{\max}=\frac{\sqrt{(\rho_{\mathrm{spec}}^2-\varrho^2)\,M}}{\lVert H\rVert_2},
$$

with $$\rho_{\mathrm{spec}}$$ the formation's specification and $$\varrho$$ the error its sensors alone produce. The key's lifetime is $$Q(\sigma_{\max})$$. The spectral radius, which decides stability, is $$1-\gamma$$ on every graph. The $$H_2$$ norm sums over all modes of the graph, so graphs with equal spectral radius tolerate different flooding.

<figure class="rx-fig" data-rx="key-lifetime">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Key lifetime on five graphs.</strong> With 196 agents and the same spectral radius, the lifetimes differ 18-fold.</figcaption>
</figure>

The specification, and with it the key's lifetime, changes along a route. Here the 196 agents escort a convoy around a 3.6 km lap, 48 laps a day, close together where the lap is confined and spread out in open water. On the torus a confined stretch wears the key up to 17 times faster than open water.

<figure class="rx-fig" data-rx="escort">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Key consumption along the route.</strong> Re-keying that follows the route takes 26 new keys a day on the torus and 95 on the ring.</figcaption>
</figure>

## The re-keying game

The adversary is an advanced persistent threat. It first listens, recording ciphertexts and released values to recover keys offline. Then it spoofs the agents' position sensors. The spoof never touches a ciphertext, yet the formation error it causes uses up part of the specification that flooding needs, so holding the formation costs key life. We pose this as a leader-follower game. The operator commits a flood level $$\sigma$$ for each segment of the route, and the adversary reads it and chooses the size $$\lambda$$ of its spoof:

$$
U_A(\sigma,\lambda)=X-c_{\mathrm{det}}\,P,\qquad
J_D(\sigma,\lambda)=c_{\mathrm{key}}\,(K+P)+w_{\mathrm{ex}}\,X,
$$

with $$X$$ the formation's expected excess over its specification, $$P$$ the probability of an alarm and $$K$$ the number of keys. We characterize the equilibrium in closed form. To deter the spoofer, a segment must leave free a share $$\kappa_s$$ of its error budget, which the graph and the adversary's cost of an alarm determine. When the tolerable flood already leaves that share, the scan of the agents' relative positions deters it alone. When $$\kappa_s<1$$, a lower flood does. Beyond that the operator picks the flood that limits the damage.

<figure class="rx-fig" data-rx="payoff-game">
  <div class="rx-stage"><noscript>This figure is interactive and needs JavaScript.</noscript></div>
  <figcaption><strong>Payoffs of the operator and the adversary.</strong> On the torus a lower flood deters the spoofer for a twentieth of a key a day, and on the ring it cuts the damage 7 times.</figcaption>
</figure>

## Papers

- S. S. Damera, M. Charitidou, A. Zoulkarni, J. S. Baras. *Control and cryptosystem co-design for encrypted nonlinear multi-agent coordination.* 2026. [arXiv:2606.07375](https://arxiv.org/abs/2606.07375)
- S. S. Damera, J. S. Baras. *A re-keying game for encrypted multi-agent control under persistent threats.* 2026. Poster at GameSec 2026. [arXiv:2607.12742](https://arxiv.org/abs/2607.12742)

<script type="module" data-rx-area="secure-fhe-control" src="{{ '/assets/research/common/js/main.js' | relative_url }}"></script>
