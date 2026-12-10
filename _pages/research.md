---
layout: page
title: Research
permalink: /research/
description:
meta_description: "Research areas of Sai Sandeep Damera, each explained with interactive figures: ternary logic gate networks for learning and monitoring, SparseMax-∂STL for planning and control under signal temporal logic, contract-based design for agentic systems engineering of robot autonomy stacks, model-based systems engineering for robotics with SysML v2 and ROS 2, and secure control of multi-agent systems under fully homomorphic encryption."
nav: true
nav_order: 0
---

<div class="research-areas">
{% assign areas = site.research | where: "listed", true | sort: "importance" %}
{% for area in areas %}
  <article class="research-area">
    {% if area.card_image %}
    <div class="research-area-shot">
      {% if area.card_image_dark %}
      <img class="research-area-shot-light" src="{{ area.card_image | relative_url }}" alt="{{ area.card_image_alt }}">
      <img class="research-area-shot-dark" src="{{ area.card_image_dark | relative_url }}" alt="{{ area.card_image_alt }}">
      {% else %}
      <img src="{{ area.card_image | relative_url }}" alt="{{ area.card_image_alt }}">
      {% endif %}
    </div>
    {% endif %}
    <div class="research-area-text">
      <h2><a href="{{ area.url | relative_url }}">{{ area.title }}</a></h2>
      <p class="research-area-sub">{{ area.description }}</p>
      {% if area.idea %}<p class="research-area-idea">{{ area.idea }}</p>{% endif %}
      {% if area.collaborators %}<p class="research-area-people">Collaborators: {% include research_collaborators.liquid people=area.collaborators %}</p>{% endif %}
      {% if area.papers %}<p class="research-area-papers">{{ area.papers }}</p>{% endif %}
    </div>
  </article>
{% endfor %}
</div>
