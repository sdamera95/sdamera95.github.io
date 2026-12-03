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

{% comment %}
TODO: one sentence on the roles you are looking for and when you are available.
TODO: advisors, if you want them named here.
{% endcomment %}

My research interests lie at the intersection of learning-based control, formal methods, model-based systems engineering, and cybersecurity for robotics. My central thrust is Assured and Active Generative Predictive Control, which aims to make learned autonomy robust outside simulation and active in reducing uncertainty. It recasts predictive control as a differentiable program where safety filters, task specifications, and active perception supply physically consistent gradients to steer generative priors, an idea I also apply to policy distillation. Because these gradients come from specifications, I write safety-critical requirements in signal temporal logic, such as staying out of a person's reach until a part is picked, and smooth its satisfaction score so gradients stay useful over long horizons without ever certifying a violating trajectory as safe. To check such requirements at runtime, I use learned networks of three-valued logic gates that answer "unknown" instead of guessing and harden into circuits a model checker can certify. At the system level, I build model-based systems engineering tools that keep these requirements tied to the robot's architecture, starting with SysML v1 in 2024. My current SysML v2 tools generate a robot's ROS2 software, a differentiable digital twin for trade studies, and the contract an AI-built component must meet, all from one architecture model. For networked fleets, I design encrypted control whose cryptosystem follows from the same specification as the controller.
