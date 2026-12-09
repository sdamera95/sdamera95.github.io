---
layout: page
title: Research
permalink: /research/
description:
meta_description: "Research areas of Sai Sandeep Damera, each explained with interactive figures: ternary logic gate networks for learning and monitoring, SparseMax-∂STL for planning and control under signal temporal logic, and contract-based design for agentic systems engineering of robot autonomy stacks."
nav: true
nav_order: 0
---

<div class="research-areas">
{% assign areas = site.research | where: "listed", true | sort: "importance" %}
{% for area in areas %}
  <a class="research-area" href="{{ area.url | relative_url }}">
    <h2>{{ area.title }}</h2>
    <p>{{ area.description }}</p>
    {% if area.papers %}<p class="research-area-papers">{{ area.papers }}</p>{% endif %}
  </a>
{% endfor %}
</div>
