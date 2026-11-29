"use client"

import Image from "next/image"
import { useMemo, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { Minus, Plus, Trash2, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { useCart } from "@/contexts/cart-context"
import { RazorpayCheckout } from "@/components/razorpay-checkout"
import { PageHeader } from '@/components/page-header'

interface SavedAddress { id: string; type: string; name: string; phone: string; street: string; city: string; state: string; pincode: string }

const subscribeToAddressChanges = (callback: () => void) => {
  window.addEventListener('storage', callback)
  window.addEventListener('addresses-updated', callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener('addresses-updated', callback)
  }
}
const getAddressSnapshot = () => localStorage.getItem('addresses') || '[]'
const getServerAddressSnapshot = () => '[]'

export default function CartPage() {
  const { state, removeItem, updateQuantity, clearCart } = useCart()
  const addressSnapshot = useSyncExternalStore(subscribeToAddressChanges, getAddressSnapshot, getServerAddressSnapshot)
  const addresses = useMemo(() => {
    try { return JSON.parse(addressSnapshot) as SavedAddress[] } catch { return [] }
  }, [addressSnapshot])
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [couponMessage, setCouponMessage] = useState('')

  const handleQuantityChange = (id: string, currentQuantity: number, increment: boolean) => {
    const newQuantity = increment ? currentQuantity + 1 : currentQuantity - 1
    updateQuantity(id, newQuantity)
  }

  const handlePaymentSuccess = () => {
    // Redirect to success page or show success message
    alert('Order placed successfully! Thank you for your purchase.')
  }

  const handlePaymentError = (error: unknown) => {
    console.error('Payment error:', error)
  }

  const activeAddressId = selectedAddressId || addresses[0]?.id || ''
  const selectedAddress = addresses.find((address) => address.id === activeAddressId)
  const remoteLocation = ['Arunachal Pradesh', 'Assam', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Sikkim', 'Tripura', 'Jammu and Kashmir', 'Ladakh', 'Andaman and Nicobar Islands', 'Lakshadweep'].includes(selectedAddress?.state || '')
  const discount = couponCode === 'WELCOME10' ? Math.min(state.total * 0.1, 500) : couponCode === 'SAVE200' && state.total >= 1500 ? 200 : 0
  const taxableSubtotal = Math.max(0, state.total - discount)
  const taxAmount = Math.round(taxableSubtotal * 0.18 * 100) / 100
  const shippingAmount = taxableSubtotal >= (remoteLocation ? 1999 : 999) ? 0 : remoteLocation ? 149 : 79
  const finalAmountInINR = taxableSubtotal + taxAmount + shippingAmount

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase()
    if (code === 'WELCOME10' || (code === 'SAVE200' && state.total >= 1500)) {
      setCouponCode(code)
      setCouponMessage(`${code} applied`)
    } else {
      setCouponCode('')
      setCouponMessage('Enter WELCOME10 or SAVE200 (₹1,500 minimum).')
    }
  }

  if (state.items.length === 0) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto text-center">
            <h1 className="text-3xl font-bold mb-4">Your Cart</h1>
            <div className="bg-muted/50 rounded-2xl p-12">
              <div className="text-muted-foreground mb-6">
                <svg
                  className="h-16 w-16 mx-auto mb-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1}
                    d="M3 3h2l.4 2M7 13h10l4-8H5.4m0 0L7 13m0 0l-2.5 5M7 13h10M7 13v8a2 2 0 002 2h6a2 2 0 002-2v-8"
                  />
                </svg>
                <h2 className="text-xl font-semibold mb-2">Your cart is empty</h2>
                <p>Looks like you have not added any items to your cart yet.</p>
              </div>
              <Link href="/products">
                <Button size="lg" className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Continue Shopping
                </Button>
              </Link>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Header />
      <PageHeader eyebrow="Checkout" title="Your cart" description="Review your products and complete your secure checkout." />
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-4 mb-8">
            <Link href="/products">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="space-y-4">
                {state.items.map((item) => (
                  <Card key={item.id} className="transition-all duration-200 hover:shadow-md">
                    <CardContent className="p-6">
                      <div className="flex gap-4">
                        <div className="relative h-20 w-20 overflow-hidden rounded-lg">
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold line-clamp-2">{item.name}</h3>
                          <p className="text-lg font-bold mt-1 text-primary">₹{item.price.toFixed(2)}</p>
                          {item.variantLabel && <p className="mt-1 text-xs text-muted-foreground">Option: {item.variantLabel}</p>}
                          <p className="mt-1 text-xs text-muted-foreground">{item.stockQuantity} available</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleQuantityChange(item.id, item.quantity, false)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-12 text-center font-medium">
                            {item.quantity}
                          </span>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleQuantityChange(item.id, item.quantity, true)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive ml-2"
                            onClick={() => removeItem(item.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-4 flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">
                          Subtotal: ₹{(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="mt-6 flex justify-between items-center">
                <Button variant="outline" onClick={clearCart}>
                  Clear Cart
                </Button>
                <Link href="/products">
                  <Button variant="ghost">
                    Continue Shopping
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-1">
              <Card className="sticky top-20 overflow-hidden">
                <div className="h-1 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500" />
                <CardContent className="p-6">
                  <h3 className="font-semibold text-lg mb-4">Order Summary</h3>

                  <div className="mb-5 space-y-2">
                    <label htmlFor="checkout-address" className="text-sm font-semibold">Deliver to</label>
                    {addresses.length ? <select id="checkout-address" value={activeAddressId} onChange={(event) => setSelectedAddressId(event.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">{addresses.map((address) => <option key={address.id} value={address.id}>{address.type}: {address.street}, {address.city}, {address.state} {address.pincode}</option>)}</select> : <div className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">Add a saved delivery address before checkout. <Link href="/addresses" className="font-bold underline">Manage addresses</Link></div>}
                    {selectedAddress && <p className="text-xs text-muted-foreground">{selectedAddress.name} · {selectedAddress.phone}</p>}
                  </div>

                  <div className="mb-5">
                    <label htmlFor="coupon" className="text-sm font-semibold">Promo code</label>
                    <div className="mt-2 flex gap-2"><input id="coupon" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} placeholder="WELCOME10" className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm" /><Button type="button" variant="outline" size="sm" onClick={applyCoupon}>Apply</Button></div>
                    {couponMessage && <p className={`mt-2 text-xs ${couponCode ? 'text-emerald-600' : 'text-muted-foreground'}`}>{couponMessage}</p>}
                  </div>

                  <div className="space-y-3 mb-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>₹{state.total.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Shipping</span>
                      <span className={shippingAmount === 0 ? 'font-medium text-green-600' : ''}>{shippingAmount ? `₹${shippingAmount.toFixed(2)}` : 'Free'}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">GST (18%)</span>
                      <span>₹{taxAmount.toFixed(2)}</span>
                    </div>
                    {discount > 0 && <div className="flex justify-between text-sm text-emerald-600"><span>Discount ({couponCode})</span><span>-₹{discount.toFixed(2)}</span></div>}
                    <div className="border-t pt-3 mt-3">
                      <div className="flex justify-between font-bold text-lg">
                        <span>Total</span>
                        <span className="text-primary">₹{finalAmountInINR.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <RazorpayCheckout
                    amount={finalAmountInINR}
                    couponCode={couponCode}
                    shippingAddress={selectedAddress ? `${selectedAddress.name}, ${selectedAddress.phone}, ${selectedAddress.street}, ${selectedAddress.city}, ${selectedAddress.state}, ${selectedAddress.pincode}` : ''}
                    shippingState={selectedAddress?.state || ''}
                    onSuccess={handlePaymentSuccess}
                    onError={handlePaymentError}
                    disabled={!selectedAddress}
                  />

                  <p className="text-xs text-muted-foreground text-center mt-3">
                    Secure checkout with SSL encryption
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  )
}
