---
layout: about
title: About
permalink: /
subtitle: Ph.D. Candidate in Electrical and Computer Engineering, University of Maryland, College Park

profile:
  align: right
  image: prof_pic.jpg
  image_circular: true
  more_info: >
    <div style="text-align: center;"><a href="https://github.com/SEIL-ISR">SEIL</a>, Institute for Systems Research</div>
    <div style="text-align: center;">University of Maryland</div>
    <div style="text-align: center;">College Park, MD</div>

selected_papers: true # includes a list of papers marked as "selected={true}"
social: true # includes social icons at the bottom of the page

announcements:
  enabled: true
  scrollable: true # adds a scroll bar beyond 3 items
  limit: 5 # newest items shown on About; all of them on /news/

latest_posts:
  enabled: false
---

I am a Ph.D. candidate in Electrical and Computer Engineering at the University of Maryland, advised by [Prof. John S. Baras](https://johnbaras.com/), and I am applying for research and engineering roles in robot learning and autonomy, with my Ph.D. expected in spring 2027.

My research interests lie at the intersection of learning-based control, formal methods, model-based systems engineering, and cybersecurity for robotics. My central thrust is _Assured and Active Generative Predictive Control_, which steers generative priors with gradients from differentiable simulation. I use signal temporal logic to capture safety-critical task semantics, but common smoothings of its robustness are unsound or lose gradient over long horizons. My sparsemax robustness is sound with horizon-independent gradients, and its exact zeros prescribe solver sparsity for up to 27× faster interior-point solves. Specification sensitivities from recorded runs also weight each step of policy distillation. At runtime, a learned monitor for these specifications can silently flip its verdict when it loses an input. My differentiable ternary logic gate networks, trained via polynomial surrogates, harden into circuits that abstain instead of flipping, verified against an exact online monitor by bounded model checking. At the system level, analyses drift from the architecture. From one SysML v2 model, my tools generate ROS2 code with a conformance monitor and a differentiable digital twin, and my assume-guarantee contract methods compute each component's weakest sound requirement given its neighbors. For security, I use game-theoretic modeling tools for advanced persistent threats and devise fully homomorphic encryption schemes for privacy-preserving networked control.
