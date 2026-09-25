import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider, useI18n } from "./context";

/**
 * I18nProvider wraps the whole site. It once returned null until mounted,
 * which blanked every page's server HTML: crawlers saw an empty <body>, and
 * notFound()/redirect() answered 200 because nothing rendered on the server.
 */
describe("I18nProvider server render", () => {
  it("renders its children on the server", () => {
    const html = renderToString(
      createElement(I18nProvider, null, createElement("h1", null, "قطع غيار المصاعد")),
    );
    expect(html).toContain("<h1>قطع غيار المصاعد</h1>");
  });

  it("serves Arabic on the server, matching the first client render", () => {
    function Probe() {
      const { locale, dir } = useI18n();
      return createElement("p", null, `${locale}-${dir}`);
    }
    expect(renderToString(createElement(I18nProvider, null, createElement(Probe)))).toContain("ar-rtl");
  });
});
