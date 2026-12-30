import { downloadBlob } from "@/lib/api"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { useId } from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import "./DocumentPreview.css"

export type PrintDocument = {
  pdfPath: string
  title: string
  number: string
  issuer?: string
  logo?: string
  address?: string | null
  npwp?: string | null
  details: [string, string][]
  columns?: string[]
  rows?: string[][]
  totals: [string, string][]
  notes?: string | null
  signatures?: string[]
}

export function DocumentPreview({
  data,
  unit,
  dialogRef,
  onClose,
}: {
  unit: number
  data: PrintDocument
  dialogRef: React.RefObject<HTMLDialogElement | null>
  onClose: () => void
}) {
  const heading = useId()
  const download = useMutation({
    mutationFn: () => downloadBlob(data.pdfPath, data.number.replace(/[^a-zA-Z0-9._-]/g, "-") + ".pdf", undefined, unit),
    onError: () => toast.error("PDF gagal diunduh. Silakan coba lagi."),
  })
  return createPortal(
    <dialog
      ref={dialogRef}
      className="erp-document"
      aria-labelledby={heading}
      onClose={onClose}
    >
      <div className="document-tools">
        <Button variant="outline" onClick={() => dialogRef.current?.close()}>
          Tutup
        </Button>
        <Button disabled={download.isPending} onClick={() => download.mutate()}>{download.isPending ? "Menyiapkan PDF..." : "Unduh PDF"}</Button>
      </div>
      <article>
        <header>
          {data.logo && <img src={data.logo} alt="" />}
          <div>
            <strong>{data.issuer}</strong>
            <div>{data.address}</div>
            {data.npwp && <div>NPWP {data.npwp}</div>}
          </div>
        </header>
        <h1 id={heading}>{data.title}</h1>
        <strong>{data.number}</strong>
        <dl>
          {data.details.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {data.rows && (
          <table>
            <thead>
              <tr>
                {(
                  data.columns ?? [
                    "Barang",
                    "Jumlah",
                    "Harga satuan",
                    "Subtotal",
                  ]
                ).map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <dl className="document-totals">
          {data.totals.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {data.notes && <p>{data.notes}</p>}
        {data.signatures && (
          <section>
            {data.signatures.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </section>
        )}
        <footer>
          {data.title} · {data.number}
        </footer>
      </article>
    </dialog>,
    document.body
  )
}
