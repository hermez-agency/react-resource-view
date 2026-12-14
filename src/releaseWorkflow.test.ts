import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"

// The release job publishes to npm through trusted publishing (OIDC): no
// long-lived token to expire. 2.3.0 and 2.4.0 had to be published by hand: the
// NPM_TOKEN secret had expired and npm answered the release job with a 404.
const workflow = readFileSync(".github/workflows/release.yml", "utf8")

/** The text of the step whose `uses:` or `name:` line matches `pattern`. */
function step(pattern: RegExp): string {
  const steps = workflow.split(/\n(?=\s+- (?:uses|name|run):)/)
  const found = steps.find((text) => pattern.test(text.split("\n")[0] ?? ""))
  if (found === undefined) throw new Error(`No step matches ${pattern}`)
  return found
}

describe("release workflow", () => {
  it("lets the job ask GitHub for an OIDC token", () => {
    expect(workflow).toMatch(/^permissions:[\s\S]*?\n\s+id-token: write$/m)
  })

  it("publishes without an npm token", () => {
    expect(workflow).not.toMatch(/secrets\.NPM_TOKEN/)
    expect(workflow).not.toMatch(/^\s+(NPM_TOKEN|NODE_AUTH_TOKEN):/m)
  })

  it("does not make setup-node write an .npmrc waiting for a token", () => {
    expect(step(/actions\/setup-node@/)).not.toMatch(/^\s+registry-url:/m)
  })

  it("upgrades npm to a version that knows trusted publishing before publishing", () => {
    // Node 22 ships npm 10; trusted publishing needs npm 11.5.1 or later.
    const upgrade = workflow.search(/npm install --global npm@\^11\.5\.1/)
    expect(upgrade).toBeGreaterThan(-1)
    expect(upgrade).toBeLessThan(workflow.search(/uses: changesets\/action@/))
  })
})
