# Contributing

Thanks for wanting to help. This project stays dependency-free on purpose: no bundler, no framework, no runtime packages beyond the vendored three.js build.

## Getting set up

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`, pick a map, deploy, and check the browser console for errors. There is no build step, so a reload is the whole dev loop.

## Guidelines

- Keep modules small and single-purpose, matching the existing layout under `src/`.
- Match the existing code style: two-space indent, ES modules, no semicolon-free lines, descriptive names.
- Do not add third-party art, audio or code with an incompatible licence. Everything in the repo should be original or generated procedurally.
- Test on at least two maps and both team sides before opening a pull request.
- Describe what changed and why in the pull request, and include a screenshot for visual changes.

## Reporting bugs

Open an issue with the map, mode, bot count, graphics setting and the exact steps that reproduce it, plus anything in the browser console. If it is a performance problem, include your GPU and rough frame rate.
