---
layout: page
title: ros2-sysmlv2
description: SysML v2 domain library for ROS2 robot architectures
img: assets/img/projects/ros2-sysmlv2.png
importance: 2
---

The first SysML v2 domain library for ROS2 robotics system architectures: 185 definitions across 17 source files covering message types, communication patterns, lifecycle, deployment, TF2, parameters, node archetypes, and the Nav2 navigation stack.

This library is the type vocabulary for modeling ROS2 systems in SysML v2. You import it from your own `.sysml` models to obtain typed handles on messages, topics, services, actions, nodes, lifecycle states, QoS profiles, TF frames, and parameters that map directly to ROS2 Jazzy semantics. Every definition is validated against actual ROS2 source. Beyond the core ROS2 interfaces, the library models Nav2's fourteen server nodes with their topic names and action servers, and a `Nav2Stack` composite that wires them together, all checked against the Nav2 Jazzy sources.

```bash
sysand add pkg:sysand/seil-isr/ros2-sysmlv2
```

- Code: [SEIL-ISR/ros2-sysmlv2](https://github.com/SEIL-ISR/ros2-sysmlv2)
- Paper: [arXiv:2610.33362](https://arxiv.org/abs/2610.33362)
