"use client"

import { useState, useEffect } from "react"
import { useParams } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Star, ShoppingCart, Minus, Plus, ArrowLeft, Loader2, GitCompareArrows, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { useCart } from "@/contexts/cart-context"
import { getApiUrl } from '@/lib/api'
import { useAuth } from '@/contexts/auth-context'
import { ProductCard } from '@/components/product-card'

interface Product {
  id: string
  name: string
  price: number
  originalPrice?: number
  imageUrl: string
  rating: number
  reviewCount: number
  isNew?: boolean
  isOnSale?: boolean
  category: string
  description: string
  stockQuantity: number
  sizes?: string[]
  colors?: string[]
  storageOptions?: string[]
}

interface Review { id: string; name: string; rating: number; comment: string; createdAt: string }

const API_URL = getApiUrl()

export default function ProductDetailPage() {
  const { id } = useParams()
  const { addItem } = useCart()
  const { state: authState } = useAuth()
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [selectedSize, setSelectedSize] = useState('')
  const [selectedColor, setSelectedColor] = useState('')
  const [selectedStorage, setSelectedStorage] = useState('')
  const [reviews, setReviews] = useState<Review[]>([])
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([])
  const [frequentlyBought, setFrequentlyBought] = useState<Product[]>([])
  const [recentProducts, setRecentProducts] = useState<Product[]>([])
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [compared, setCompared] = useState(false)
  const [variantError, setVariantError] = useState('')

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const response = await fetch(`${API_URL}/products/${id}`)
        if (!response.ok) throw new Error('Product not found')
        setProduct(await response.json())
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        setLoading(false)
      }
    }
    fetchProduct()
  }, [id])

  useEffect(() => {
    if (!product) return
    const viewed = JSON.parse(localStorage.getItem('recentlyViewed') || '[]') as Product[]
    setRecentProducts(viewed.filter((item) => item.id !== product.id).slice(0, 4))
    localStorage.setItem('recentlyViewed', JSON.stringify([product, ...viewed.filter((item) => item.id !== product.id)].slice(0, 8)))
    fetch(`${API_URL}/products/${product.id}/reviews`).then((response) => response.ok ? response.json() : []).then(setReviews)
    fetch(`${API_URL}/products?category=${encodeURIComponent(product.category)}`).then((response) => response.ok ? response.json() : []).then((items: Product[]) => setRelatedProducts(items.filter((item) => item.id !== product.id).slice(0, 4)))
    fetch(`${API_URL}/products/${product.id}/frequently-bought`).then((response) => response.ok ? response.json() : []).then(setFrequentlyBought)
    const compareIds = JSON.parse(localStorage.getItem('compareProducts') || '[]') as string[]
    setCompared(compareIds.includes(product.id))
  }, [product])

  const handleAddToCart = () => {
    if (!product) return
    if ((product.sizes?.length && !selectedSize) || (product.colors?.length && !selectedColor) || (product.storageOptions?.length && !selectedStorage)) {
      setVariantError('Choose an option for each available variant before adding to cart.')
      return
    }
    setVariantError('')
    addItem({
      id: `${product.id}:${[selectedSize, selectedColor, selectedStorage].filter(Boolean).join('|')}`,
      productId: product.id,
      name: product.name,
      price: product.price,
      image: product.imageUrl,
      stockQuantity: product.stockQuantity,
      variantLabel: [selectedSize, selectedColor, selectedStorage].filter(Boolean).join(' / ') || undefined,
    })
    if (quantity > 1) {
      for (let index = 1; index < quantity; index++) {
        addItem({
          id: `${product.id}:${[selectedSize, selectedColor, selectedStorage].filter(Boolean).join('|')}`,
          productId: product.id,
          name: product.name,
          price: product.price,
          image: product.imageUrl,
          stockQuantity: product.stockQuantity,
          variantLabel: [selectedSize, selectedColor, selectedStorage].filter(Boolean).join(' / ') || undefined,
        })
      }
    }
  }

  const toggleCompare = () => {
    if (!product) return
    const ids = JSON.parse(localStorage.getItem('compareProducts') || '[]') as string[]
    const next = ids.includes(product.id) ? ids.filter((productId) => productId !== product.id) : [...ids, product.id].slice(-4)
    localStorage.setItem('compareProducts', JSON.stringify(next))
    setCompared(next.includes(product.id))
  }

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!authState.token) { setReviewMessage('Sign in to leave a review.'); return }
    const response = await fetch(`${API_URL}/products/${product?.id}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authState.token}` },
      body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
    })
    const result = await response.json()
    if (!response.ok) { setReviewMessage(result.error || 'Could not submit review.'); return }
    setReviews((current) => [result, ...current])
    setReviewComment('')
    setReviewMessage('Thanks, your review was posted.')
    setProduct((current) => current ? { ...current, rating: Number((((current.rating * current.reviewCount) + reviewRating) / (current.reviewCount + 1)).toFixed(1)), reviewCount: current.reviewCount + 1 } : current)
  }

  const discount = product?.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0

  if (loading) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="container mx-auto px-4 py-8 flex items-center justify-center h-96">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
            <p className="text-muted-foreground">Loading product...</p>
          </div>
        </div>
        <Footer />
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="container mx-auto px-4 py-8 flex items-center justify-center h-96">
          <div className="text-center">
            <p className="text-destructive mb-4">Error: {error || 'Product not found'}</p>
            <Link href="/products">
              <Button>Back to Products</Button>
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Header />

      <div className="container mx-auto px-4 py-8">
        <Link href="/products" className="inline-flex items-center text-muted-foreground hover:text-primary transition-colors mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Products
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Product Image */}
          <div className="relative aspect-square overflow-hidden rounded-2xl shadow-2xl shadow-indigo-500/10">
            <Image
              src={product.imageUrl}
              alt={product.name}
              fill
              className="object-cover"
              priority
            />
            <div className="absolute top-4 left-4 flex flex-col gap-2">
              {product.isNew && <Badge className="bg-emerald-500 shadow-sm">New</Badge>}
              {product.isOnSale && discount > 0 && <Badge variant="destructive" className="shadow-sm">-{discount}%</Badge>}
            </div>
          </div>

          {/* Product Info */}
          <div>
            <Link href={`/products?category=${product.category}`} className="text-sm text-primary hover:underline capitalize font-medium">
              {product.category}
            </Link>

            <h1 className="text-3xl font-bold mt-2 mb-4">{product.name}</h1>

            <div className="flex items-center gap-2 mb-4">
              <div className="flex">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`h-5 w-5 ${i < Math.floor(product.rating) ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`}
                  />
                ))}
              </div>
              <span className="text-sm text-muted-foreground">({product.reviewCount} reviews)</span>
            </div>

            <div className="flex items-center gap-3 mb-6">
              <span className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">₹{product.price.toFixed(2)}</span>
              {product.originalPrice && (
                <span className="text-xl text-muted-foreground line-through">₹{product.originalPrice.toFixed(2)}</span>
              )}
            </div>

            <p className="text-muted-foreground mb-6 leading-relaxed">{product.description}</p>

            {product.sizes?.length ? <VariantSelector label="Size" values={product.sizes} value={selectedSize} onChange={setSelectedSize} /> : null}
            {product.colors?.length ? <VariantSelector label="Color" values={product.colors} value={selectedColor} onChange={setSelectedColor} /> : null}
            {product.storageOptions?.length ? <VariantSelector label="Storage" values={product.storageOptions} value={selectedStorage} onChange={setSelectedStorage} /> : null}
            {variantError && <p className="-mt-3 mb-4 text-sm font-medium text-red-600">{variantError}</p>}

            <div className="mb-6">
              {product.stockQuantity > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-green-600 border-green-600">In Stock ({product.stockQuantity})</Badge>
                  {product.stockQuantity <= 10 && <span className="text-sm font-semibold text-amber-600">Only {product.stockQuantity} left</span>}
                </div>
              ) : (
                <Badge variant="outline" className="text-red-600 border-red-600">Out of Stock</Badge>
              )}
            </div>

            {/* Quantity Selector */}
            <div className="flex items-center gap-4 mb-6">
              <span className="text-sm font-medium">Quantity:</span>
              <div className="flex items-center border rounded-lg">
                <Button variant="ghost" size="icon" onClick={() => setQuantity(Math.max(1, quantity - 1))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-12 text-center font-medium">{quantity}</span>
                <Button variant="ghost" size="icon" disabled={quantity >= product.stockQuantity} onClick={() => setQuantity(Math.min(product.stockQuantity, quantity + 1))}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg shadow-indigo-500/25 text-base py-6"
              onClick={handleAddToCart}
              disabled={product.stockQuantity === 0}
            >
              <ShoppingCart className="h-5 w-5 mr-2" />
              Add to Cart
            </Button>
            <Button variant="outline" size="lg" onClick={toggleCompare} className="shrink-0">
              {compared ? <Check className="mr-2 h-4 w-4" /> : <GitCompareArrows className="mr-2 h-4 w-4" />}
              {compared ? 'Added to compare' : 'Compare'}
            </Button>
            </div>
          </div>
        </div>

        <section className="mt-16 grid gap-12 border-t border-border pt-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-violet-600">Customer reviews</p>
            <h2 className="mt-2 text-2xl font-black">Share your experience</h2>
            <form onSubmit={submitReview} className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
              <label className="block text-sm font-semibold">Your rating
                <select value={reviewRating} onChange={(event) => setReviewRating(Number(event.target.value))} className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3">
                  {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? '' : 's'}</option>)}
                </select>
              </label>
              <textarea value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} required minLength={5} placeholder="What did you think of this product?" className="min-h-28 w-full rounded-xl border border-input bg-background p-3 text-sm" />
              <Button type="submit" disabled={!authState.isAuthenticated}>Post review</Button>
              {!authState.isAuthenticated && <p className="text-xs text-muted-foreground">Sign in to leave a review.</p>}
              {reviewMessage && <p className="text-sm text-violet-600">{reviewMessage}</p>}
            </form>
          </div>
          <div>
            <h2 className="text-2xl font-black">Reviews ({reviews.length})</h2>
            <div className="mt-5 space-y-3">
              {reviews.map((review) => <article key={review.id} className="rounded-2xl border border-border bg-card p-5"><div className="flex items-center justify-between"><p className="font-bold">{review.name}</p><p className="flex items-center gap-1 text-sm font-bold text-amber-500"><Star className="h-4 w-4 fill-current" />{review.rating}/5</p></div><p className="mt-3 text-sm leading-6 text-muted-foreground">{review.comment}</p><p className="mt-3 text-xs text-muted-foreground">{new Date(review.createdAt).toLocaleDateString('en-IN')}</p></article>)}
              {!reviews.length && <p className="rounded-xl bg-muted/40 p-5 text-sm text-muted-foreground">No reviews yet. Be the first to share your experience.</p>}
            </div>
          </div>
        </section>

        {relatedProducts.length > 0 && <section className="mt-16 border-t border-border pt-10"><p className="text-sm font-bold uppercase tracking-wider text-violet-600">Picked for you</p><h2 className="mt-2 mb-6 text-2xl font-black">You may also like</h2><div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{relatedProducts.map((item) => <ProductCard key={item.id} product={{ id: item.id, name: item.name, price: item.price, originalPrice: item.originalPrice, image: item.imageUrl, rating: item.rating, reviews: item.reviewCount, stockQuantity: item.stockQuantity }} />)}</div></section>}
        {frequentlyBought.length > 0 && <section className="mt-16 border-t border-border pt-10"><p className="text-sm font-bold uppercase tracking-wider text-violet-600">Popular pairing</p><h2 className="mt-2 mb-6 text-2xl font-black">Frequently bought together</h2><div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{frequentlyBought.map((item) => <ProductCard key={item.id} product={{ id: item.id, name: item.name, price: item.price, originalPrice: item.originalPrice, image: item.imageUrl, rating: item.rating, reviews: item.reviewCount, stockQuantity: item.stockQuantity }} />)}</div></section>}
        {recentProducts.length > 0 && <section className="mt-16 border-t border-border pt-10"><p className="text-sm font-bold uppercase tracking-wider text-violet-600">Recently explored</p><h2 className="mt-2 mb-6 text-2xl font-black">Pick up where you left off</h2><div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{recentProducts.map((item) => <ProductCard key={item.id} product={{ id: item.id, name: item.name, price: item.price, originalPrice: item.originalPrice, image: item.imageUrl, rating: item.rating, reviews: item.reviewCount, stockQuantity: item.stockQuantity }} />)}</div></section>}
      </div>

      <Footer />
    </div>
  )
}

function VariantSelector({ label, values, value, onChange }: { label: string; values: string[]; value: string; onChange: (value: string) => void }) {
  return <fieldset className="mb-5"><legend className="mb-2 text-sm font-semibold">{label}</legend><div className="flex flex-wrap gap-2">{values.map((option) => <button key={option} type="button" onClick={() => onChange(option)} className={`rounded-xl border px-3 py-2 text-sm transition ${value === option ? 'border-violet-600 bg-violet-600 text-white' : 'border-border hover:border-violet-400'}`}>{option}</button>)}</div></fieldset>
}
