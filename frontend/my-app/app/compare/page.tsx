"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeftRight, X } from "lucide-react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { getApiUrl } from "@/lib/api"

const API_URL = getApiUrl()
interface Product { id: string; name: string; category: string; price: number; originalPrice?: number; imageUrl: string; rating: number; reviewCount: number; stockQuantity: number; description: string; sizes?: string[]; colors?: string[]; storageOptions?: string[] }

export default function ComparePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const ids = JSON.parse(localStorage.getItem("compareProducts") || "[]") as string[]
    Promise.all(ids.slice(0, 4).map((id) => fetch(`${API_URL}/products/${id}`).then((response) => response.ok ? response.json() : null)))
      .then((items: (Product | null)[]) => setProducts(items.filter((item): item is Product => item !== null)))
      .finally(() => setReady(true))
  }, [])

  const removeProduct = (id: string) => {
    const next = products.filter((product) => product.id !== id)
    setProducts(next)
    localStorage.setItem("compareProducts", JSON.stringify(next.map((product) => product.id)))
  }

  const rows: Array<[string, (product: Product) => React.ReactNode]> = [
    ["Price", (product) => <span className="font-black text-violet-600">₹{product.price.toLocaleString("en-IN")}</span>],
    ["Category", (product) => product.category],
    ["Customer rating", (product) => `${product.rating || 0} / 5 (${product.reviewCount || 0})`],
    ["Availability", (product) => product.stockQuantity > 0 ? `${product.stockQuantity} in stock` : "Out of stock"],
    ["Sizes", (product) => product.sizes?.join(", ") || "Not applicable"],
    ["Colors", (product) => product.colors?.join(", ") || "Not applicable"],
    ["Storage", (product) => product.storageOptions?.join(", ") || "Not applicable"],
    ["Description", (product) => product.description],
  ]

  return (
    <div className="min-h-screen"><Header /><PageHeader eyebrow="Product tools" title="Compare products" description="Compare price, availability, ratings, and options side by side." />
      <main className="container mx-auto max-w-7xl px-4 py-10">
        {!ready ? <div className="py-16 text-center text-muted-foreground">Loading comparison…</div> : products.length < 2 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center"><ArrowLeftRight className="mx-auto h-10 w-10 text-violet-600" /><h2 className="mt-4 text-xl font-black">Add at least two products</h2><p className="mt-2 text-sm text-muted-foreground">Use the compare control on product cards to build your comparison.</p><Link href="/products"><Button className="mt-5">Browse products</Button></Link></div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card"><table className="w-full min-w-[700px] table-fixed text-left"><thead><tr><th className="w-40 p-4 text-sm text-muted-foreground">Product</th>{products.map((product) => <th key={product.id} className="p-4 align-top"><div className="flex items-start justify-between gap-2"><div><Link href={`/products/${product.id}`} className="font-black hover:text-violet-600">{product.name}</Link><p className="mt-1 text-xs text-muted-foreground">{product.category}</p></div><button title="Remove product" onClick={() => removeProduct(product.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-red-500/10 hover:text-red-600"><X className="h-4 w-4" /></button></div></th>)}</tr></thead><tbody>{rows.map(([label, render]) => <tr key={label} className="border-t border-border"><th className="p-4 text-sm font-semibold text-muted-foreground">{label}</th>{products.map((product) => <td key={product.id} className="p-4 text-sm">{render(product)}</td>)}</tr>)}</tbody></table></div>
        )}
      </main><Footer />
    </div>
  )
}
