"use client"

import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react'

export interface CartItem {
  id: string
  productId: string
  name: string
  price: number
  image: string
  quantity: number
  stockQuantity: number
  variantLabel?: string
}

type CartItemInput = Omit<CartItem, 'quantity' | 'productId' | 'stockQuantity'> &
  Partial<Pick<CartItem, 'productId' | 'stockQuantity'>>

interface CartState {
  items: CartItem[]
  total: number
  itemCount: number
}

type CartAction =
  | { type: 'ADD_ITEM'; payload: CartItemInput }
  | { type: 'REMOVE_ITEM'; payload: string }
  | { type: 'UPDATE_QUANTITY'; payload: { id: string; quantity: number } }
  | { type: 'CLEAR_CART' }
  | { type: 'HYDRATE'; payload: CartState }

interface CartContextType {
  state: CartState
  addItem: (item: CartItemInput) => void
  removeItem: (id: string) => void
  updateQuantity: (id: string, quantity: number) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextType | undefined>(undefined)

const cartReducer = (state: CartState, action: CartAction): CartState => {
  switch (action.type) {
    case 'ADD_ITEM': {
      const maxStock = Math.max(0, action.payload.stockQuantity ?? Number.MAX_SAFE_INTEGER)
      if (maxStock === 0) return state
      const existingItem = state.items.find(item => item.id === action.payload.id)
      
      if (existingItem) {
        const updatedItems = state.items.map(item =>
          item.id === action.payload.id
            ? { ...item, stockQuantity: maxStock, quantity: Math.min(maxStock, item.quantity + 1) }
            : item
        )
        return calculateCartTotals({ ...state, items: updatedItems })
      } else {
        const newItem = {
          ...action.payload,
          productId: action.payload.productId || action.payload.id,
          stockQuantity: maxStock,
          quantity: 1,
        }
        return calculateCartTotals({ ...state, items: [...state.items, newItem] })
      }
    }
    
    case 'REMOVE_ITEM': {
      const updatedItems = state.items.filter(item => item.id !== action.payload)
      return calculateCartTotals({ ...state, items: updatedItems })
    }
    
    case 'UPDATE_QUANTITY': {
      if (action.payload.quantity <= 0) {
        const updatedItems = state.items.filter(item => item.id !== action.payload.id)
        return calculateCartTotals({ ...state, items: updatedItems })
      }
      
      const updatedItems = state.items.map(item =>
        item.id === action.payload.id
          ? { ...item, quantity: Math.min(item.stockQuantity, action.payload.quantity) }
          : item
      )
      return calculateCartTotals({ ...state, items: updatedItems })
    }
    
    case 'CLEAR_CART':
      return { items: [], total: 0, itemCount: 0 }

    case 'HYDRATE':
      return calculateCartTotals({
        ...action.payload,
        items: action.payload.items.map((item) => ({
          ...item,
          productId: item.productId || item.id.split(':')[0],
          stockQuantity: item.stockQuantity ?? Number.MAX_SAFE_INTEGER,
        })),
      })

    default:
      return state
  }
}

const calculateCartTotals = (state: CartState): CartState => {
  const total = state.items.reduce((sum, item) => sum + (item.price * item.quantity), 0)
  const itemCount = state.items.reduce((sum, item) => sum + item.quantity, 0)
  return { ...state, total, itemCount }
}

interface CartProviderProps {
  children: ReactNode
}

export const CartProvider: React.FC<CartProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(cartReducer, {
    items: [],
    total: 0,
    itemCount: 0
  })

  // Load cart from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cart')
      if (saved) {
        try {
          dispatch({ type: 'HYDRATE', payload: JSON.parse(saved) })
        } catch {}
      }
    }
  }, [])

  // Save cart to localStorage on every change
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('cart', JSON.stringify(state))
    }
  }, [state])

  const addItem = (item: CartItemInput) => {
    dispatch({ type: 'ADD_ITEM', payload: item })
  }

  const removeItem = (id: string) => {
    dispatch({ type: 'REMOVE_ITEM', payload: id })
  }

  const updateQuantity = (id: string, quantity: number) => {
    dispatch({ type: 'UPDATE_QUANTITY', payload: { id, quantity } })
  }

  const clearCart = () => {
    dispatch({ type: 'CLEAR_CART' })
  }

  const value = {
    state,
    addItem,
    removeItem,
    updateQuantity,
    clearCart
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = (): CartContextType => {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }
  return context
}