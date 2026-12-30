import Markdown from "react-markdown"
import { Card, CardContent } from "@/components/ui/card"
import guide from "./panduan-o2c.md?raw"

const chapters = guide
  .split(/^## /m)
  .slice(1)
  .map((chapter) => {
    const [title, ...body] = chapter.trim().split("\n")
    return {
      title: title.trim(),
      body: body.join("\n"),
      id: title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-"),
    }
  })

export default function O2cGuide() {
  return (
    <div
      lang="id"
      className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <Card className="lg:sticky lg:top-20">
        <CardContent>
          <nav aria-label="Isi panduan">
            <h2 className="font-heading mb-3 text-sm leading-5 font-semibold text-ink-strong">Isi panduan</h2>
            <ol className="space-y-1">
              {chapters.map(({ title, id }, index) => (
                <li key={id}>
                  <a
                    className="flex gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-accent focus-visible:outline-primary"
                    href={`#${id}`}
                  >
                    <span className="tabular-nums text-muted-foreground">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </CardContent>
      </Card>
      <article className="flex flex-col gap-6">
        {chapters.map(({ title, body, id }) => (
          <Card key={id} id={id} className="scroll-mt-20">
            <CardContent>
              <h2 className="font-heading mb-4 border-l-2 border-primary pl-3 text-lg leading-6 font-semibold tracking-tight text-ink-strong">
                {title}
              </h2>
              <div className="max-w-prose text-sm leading-relaxed [&_li]:pl-1 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_p+p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
                <Markdown>{body}</Markdown>
              </div>
            </CardContent>
          </Card>
        ))}
      </article>
    </div>
  )
}
