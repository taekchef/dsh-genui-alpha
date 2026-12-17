# dshGenUI 2.0 alpha

A new inline renderer for DSH Web. [中文使用说明](README.zh-CN.md) · [Model guidance](SKILL.md)

The assistant writes HTML in a dsh-ui Markdown fence. Each view gets isolated JavaScript, CSS, SVG, Canvas, optional local ECharts, a shared design system and an optional ui.context API for the next user message. There is no legacy JSON component renderer. The model chooses both presentation and local logic.

Build with Node 22.18+ and pnpm 11. Run `pnpm install --frozen-lockfile` and `pnpm check`. Run `pnpm preview preview.html examples/名额与候补.md` for an offline interactive sample. Use `npm pack` for an installable tarball. The DSH Web host provides @deepseek-ai/dsh-llm. Verified on DSH 0.2.2-rc.1 in an isolated Web profile.

Experimental. Use a separate test profile. Never enter secrets into a model-authored view. The context bridge is best effort, only attaches changed selections, and does not grant permission to perform actions. Views reset on reload. Existing site content and design notes describe the previous release.
