---
layout: page
permalink: /publications/
title: publications
description: Grouped by research area.
nav: true
nav_order: 1
---

{% include bib_search.liquid %}

<div class="publications">

<h2 class="bibliography">Robot Learning and Controls</h2>
{% bibliography --query @*[area=learning] %}

<h2 class="bibliography">Model-Based Systems Engineering for Robotics</h2>
{% bibliography --query @*[area=mbse] %}

<h2 class="bibliography">Neurosymbolic AI</h2>
{% bibliography --query @*[area=neurosymbolic] %}

<h2 class="bibliography">Cybersecurity for Robotics</h2>
{% bibliography --query @*[area=security] %}

</div>
