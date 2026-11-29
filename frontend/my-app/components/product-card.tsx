"use client"

import Link from "next/link"
import Image from "next/image"
import { Star, ShoppingCart, Heart, GitCompareArrows, Check } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useCart } from "@/contexts/cart-context"
import { useWishlist } from "@/contexts/wishlist-context"

interface Product {
  id: string
  name: string
  price: number
  originalPrice?: number
  image: string
  rating: number
  reviews: number
  isNew?: boolean
  isOnSale?: boolean
  stockQuantity?: number
}

interface ProductCardProps {
  product: Product
}

export function ProductCard({ product }: ProductCardProps) {
  const { addItem } = useCart()
  const { addItem: addToWishlist, removeItem: removeFromWishlist, isWishlisted } = useWishlist()

  const wishlisted = isWishlisted(product.id)
  const [compared, setCompared] = useState(false)

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault()
    if (wishlisted) {
      removeFromWishlist(product.id)
    } else {
      addToWishlist({
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        rating: product.rating,
      })
    }
  }

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0

  const handleAddToCart = () => {
    if ((product.stockQuantity ?? 1) < 1) return
    addItem({
      id: product.id,
      productId: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      stockQuantity: product.stockQuantity,
    })
  }

  const toggleCompare = () => {
    const ids = JSON.parse(localStorage.getItem('compareProducts') || '[]') as string[]
    const next = ids.includes(product.id) ? ids.filter((id) => id !== product.id) : [...ids, product.id].slice(-4)
    localStorage.setItem('compareProducts', JSON.stringify(next))
    setCompared(next.includes(product.id))
  }

  return (
    <Card className="group overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-xl h-full flex flex-col">
      <Link href={`/products/${product.id}`}>
        <div className="relative aspect-square overflow-hidden">
          <Image
            src={product.image}
            alt={product.name}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-110"
          />
          {/* Gradient overlay on hover */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          <div className="absolute top-2 left-2 flex flex-col gap-1">
            {product.isNew && (
              <Badge variant="default" className="bg-emerald-500 hover:bg-emerald-600 shadow-sm">New</Badge>
            )}
            {product.isOnSale && discount > 0 && (
              <Badge variant="destructive" className="shadow-sm">-{discount}%</Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2 opacity-0 transition-all duration-300 group-hover:opacity-100 bg-white/80 hover:bg-white text-foreground rounded-full h-8 w-8"
            onClick={handleWishlist}
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'fill-red-500 text-red-500' : ''}`} />
          </Button>
        </div>

        <CardContent className="p-4 flex-1">
          <h3 className="font-semibold text-sm mb-2 line-clamp-2 min-h-[2.5rem]">{product.name}</h3>

          <div className="flex items-center gap-1 mb-2">
            <div className="flex items-center">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className={`h-3 w-3 ${
                    i < Math.floor(product.rating)
                      ? "fill-yellow-400 text-yellow-400"
                      : "text-muted-foreground"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground">({product.reviews})</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-bold text-lg text-primary">₹{product.price.toFixed(2)}</span>
            {product.originalPrice && (
              <span className="text-sm text-muted-foreground line-through">
                ₹{product.originalPrice.toFixed(2)}
              </span>
            )}
          </div>
          {typeof product.stockQuantity === 'number' && product.stockQuantity > 0 && product.stockQuantity <= 10 && <p className="mt-2 text-xs font-bold text-amber-600">Only {product.stockQuantity} left</p>}
          {product.stockQuantity === 0 && <p className="mt-2 text-xs font-bold text-red-600">Currently unavailable</p>}
        </CardContent>
      </Link>

      <CardFooter className="flex gap-2 p-4 pt-0">
        <Button className="flex-1 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-sm" size="sm" onClick={handleAddToCart} disabled={(product.stockQuantity ?? 1) < 1}>
          <ShoppingCart className="h-4 w-4 mr-2" />
          {(product.stockQuantity ?? 1) < 1 ? 'Out of stock' : 'Add to Cart'}
        </Button>
        <Button variant="outline" size="icon" title={compared ? 'Remove from compare' : 'Add to compare'} onClick={toggleCompare}>
          {compared ? <Check className="h-4 w-4" /> : <GitCompareArrows className="h-4 w-4" />}
        </Button>
      </CardFooter>
    </Card>
  )
}
