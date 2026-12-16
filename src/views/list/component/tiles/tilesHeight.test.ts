import { describe, expect, it } from "vitest"
import { tilesHeightOf } from "@/views/list/component/tiles/tilesHeight"

describe("tilesHeightOf", () => {
  it("fills down to the bottom of a tall window, with no ceiling", () => {
    // 1776px window, workspace starting at 200px: far past the old 44rem.
    expect(tilesHeightOf("fill", 200, 1776)).toBe("1560px")
  })

  it("follows where the workspace really starts", () => {
    expect(tilesHeightOf("fill", 320, 1000)).toBe("664px")
  })

  it("never goes under the minimum", () => {
    expect(tilesHeightOf("fill", 600, 800)).toBe("420px")
  })

  it("takes a CSS value as it is", () => {
    expect(tilesHeightOf("44rem", 200, 1776)).toBe("44rem")
    expect(tilesHeightOf("70vh", 200, 1776)).toBe("70vh")
  })

  it("leaves the height to the panels with auto", () => {
    expect(tilesHeightOf("auto", 200, 1776)).toBeUndefined()
  })
})
