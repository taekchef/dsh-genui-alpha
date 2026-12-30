# dshGenUI 2.0 alpha

**[GenUI Live dev.33 · 独立评审与研究记录](research/evidence/product/GenUI-alpha3/dev.33/README.md)** · [给 Neon 的评审问题](research/evidence/product/GenUI-alpha3/dev.33/Review.md) · [16 次 Flash 实测与完整回答](research/evidence/product/GenUI-alpha3/dev.33/02-flash/README.md)

Inline answers for DSH Web. [中文使用说明](README.zh-CN.md) · [开发进度](docs/alpha-handoff.md) · [项目讨论](research/README.md) · [Live guidance](src/plugin/live.md) · [HTML guidance](SKILL.md)

**Live v1 developer preview**. [Setup and examples](docs/genui-live.md) cover streaming Markdown with JSX components, QuickJS in a Worker and a fixed renderer. Enable it in a separate DSH Web profile. All Live flags default to off. The following instructions describe the existing HTML mode.

The assistant writes HTML in a dsh-ui Markdown fence. Each view gets isolated JavaScript, CSS, SVG, Canvas, optional local ECharts, a shared design system and an optional ui.context API for the next user message. Plain Markdown stays with DSH. Views use the existing Web renderer and load the chart library only when referenced. The model chooses the layout and local logic.

Build with Node 22.18+ and pnpm 11. Run `pnpm install --frozen-lockfile` and `pnpm check`. Run `pnpm preview preview.html examples/柜子能竖起来吗.md examples/小店退款试算.md` for an offline interactive sample. Use `npm pack` for an installable tarball. The DSH Web host provides @deepseek-ai/dsh-llm. Verified on DSH 0.2.2-rc.1 in an isolated Web profile.

The plugin embeds its own guidance. If you installed the legacy JSON-based genui skill separately, move that copy out of the skill search paths and start a fresh session.

Experimental. Use a separate test profile. Never enter secrets into a model-authored view. The context bridge is best effort, only attaches changed selections, and does not grant permission to perform actions. Views reset on reload. Existing site content and design notes describe the previous release.
