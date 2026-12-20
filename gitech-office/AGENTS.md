# gitech-office

Agent SDK project (`@grok/agent-sdk`). The served agent's prompt is `bot/instructions.md`.

## Loop

```bash
agent-sdk validate --dir .
agent-sdk info --dir . --json
agent-sdk run --dir . --message "..."
agent-sdk eval --dir .
npm run check
npm test   # deterministic workflow tests
```

Run the CLI under Node, never Bun.

## Layout

- `bot/instructions.md` is the dispatcher. Keep it short.
- `bot/tools/<name>.ts` is one tool per file. The filename is the tool name.
- `bot/subagents/<id>/` is one worker. Job law is `instructions.md`.
- `bot/lib/` is shared code. Never discovered. `model.ts` holds statuses, roles and the provisional policy settings; `workflow.ts` holds the business rules; `store.ts` is the only storage access.
- `tests/` is deterministic workflow tests (`node --test`).
- `evals/` is filesystem evals (`evals/evals.config.ts` required).

## Do not

- Grow host TypeScript for formatting, classification, or reply composition.
- Add npm deps on a first cut.
- Point `serve` at a parent folder during bring-up.
