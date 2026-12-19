import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";

describe("MarkdownRenderer safety", () => {
  it("strips raw HTML and never renders script or onerror payloads", () => {
    const html = renderToStaticMarkup(
      createElement(MarkdownRenderer, {
        content: [
          "Hello **world**",
          "",
          '<script>alert("xss")</script>',
          '<img src="x" onerror="alert(1)" />',
          '<div onclick="alert(1)">click</div>',
        ].join("\n"),
      }),
    );

    expect(html).toContain("<strong>world</strong>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("onclick");
  });

  it("blocks unsafe link and image URLs while allowing safe ones", () => {
    const html = renderToStaticMarkup(
      createElement(MarkdownRenderer, {
        content: [
          "[Safe](https://example.com)",
          "[Relative](/posts/hello)",
          "[Bad JS](javascript:alert(1))",
          "[Bad Data](data:text/html,<script>alert(1)</script>)",
          "![Insecure](http://insecure.example.com/a.png)",
          "![Secure](https://cdn.example.com/a.png)",
        ].join("\n\n"),
      }),
    );

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('href="/posts/hello"');
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("http://insecure.example.com/a.png");
    expect(html).toContain('src="https://cdn.example.com/a.png"');
  });
});
