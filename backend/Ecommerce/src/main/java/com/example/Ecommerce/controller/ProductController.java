package com.example.Ecommerce.controller;

import com.example.Ecommerce.entity.Product;
import com.example.Ecommerce.entity.ProductReview;
import com.example.Ecommerce.entity.Order;
import com.example.Ecommerce.entity.OrderItem;
import com.example.Ecommerce.entity.User;
import com.example.Ecommerce.repository.OrderRepository;
import com.example.Ecommerce.repository.ProductRepository;
import com.example.Ecommerce.repository.ProductReviewRepository;
import com.example.Ecommerce.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Optional;
import java.util.Map;

@RestController
@RequestMapping("/products")
public class ProductController {
    
    @Autowired
    private ProductRepository productRepository;
    
    @Autowired
    private ProductService productService;

    @Autowired
    private ProductReviewRepository reviewRepository;

    @Autowired
    private OrderRepository orderRepository;

    @GetMapping("/{id}/frequently-bought")
    public ResponseEntity<List<Product>> getFrequentlyBoughtTogether(@PathVariable String id) {
        Map<String, Long> counts = new java.util.HashMap<>();
        for (Order order : orderRepository.findAll()) {
            if (!java.util.Set.of(Order.OrderStatus.PAID, Order.OrderStatus.PROCESSING,
                    Order.OrderStatus.SHIPPED, Order.OrderStatus.OUT_FOR_DELIVERY,
                    Order.OrderStatus.DELIVERED).contains(order.getStatus())) continue;
            List<OrderItem> items = order.getOrderItems();
            if (items == null || items.stream().noneMatch(item -> id.equals(item.getProductId()))) continue;
            items.stream().map(OrderItem::getProductId).filter(productId -> productId != null && !id.equals(productId))
                    .forEach(productId -> counts.merge(productId, 1L, Long::sum));
        }
        List<Product> suggestions = counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(4)
                .map(entry -> productRepository.findById(entry.getKey()).orElse(null))
                .filter(java.util.Objects::nonNull)
                .toList();
        return ResponseEntity.ok(suggestions);
    }

    @GetMapping("/{id}/reviews")
    public ResponseEntity<List<ProductReview>> getReviews(@PathVariable String id) {
        return ResponseEntity.ok(reviewRepository.findByProductIdOrderByCreatedAtDesc(id));
    }

    @PostMapping("/{id}/reviews")
    public ResponseEntity<?> addReview(@PathVariable String id,
                                       @RequestBody Map<String, Object> body,
                                       Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Sign in to leave a review"));
        }
        Product product = productRepository.findById(id).orElse(null);
        if (product == null) return ResponseEntity.notFound().build();
        int rating = ((Number) body.getOrDefault("rating", 0)).intValue();
        String comment = String.valueOf(body.getOrDefault("comment", "")).trim();
        if (rating < 1 || rating > 5 || comment.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Provide a 1-5 rating and a review"));
        }

        ProductReview review = new ProductReview();
        review.setProductId(id);
        review.setUserId(user.getId());
        review.setName(user.getName());
        review.setRating(rating);
        review.setComment(comment);
        reviewRepository.save(review);

        List<ProductReview> reviews = reviewRepository.findByProductId(id);
        double average = reviews.stream().mapToInt(ProductReview::getRating).average().orElse(rating);
        product.setRating(Math.round(average * 10.0) / 10.0);
        product.setReviewCount(reviews.size());
        productRepository.save(product);
        return ResponseEntity.status(HttpStatus.CREATED).body(review);
    }
    
    // Get all products with optional filtering
    @GetMapping
    public ResponseEntity<List<Product>> getAllProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(defaultValue = "false") boolean featured) {
        
        try {
            List<Product> products;
            
            if (featured) {
                products = productRepository.findFeaturedProducts();
            } else if (category != null || search != null || minPrice != null || maxPrice != null) {
                products = productService.findProductsByCriteria(category, search, minPrice, maxPrice);
            } else {
                products = productRepository.findAll();
            }
            
            return ResponseEntity.ok(products);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Get product by ID
    @GetMapping("/{id}")
    public ResponseEntity<Product> getProductById(@PathVariable String id) {
        try {
            Optional<Product> product = productRepository.findById(id);
            return product.map(ResponseEntity::ok)
                         .orElse(ResponseEntity.notFound().build());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Get products by category
    @GetMapping("/category/{category}")
    public ResponseEntity<List<Product>> getProductsByCategory(@PathVariable String category) {
        try {
            List<Product> products = productRepository.findByCategoryIgnoreCase(category);
            return ResponseEntity.ok(products);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Get all categories
    @GetMapping("/categories")
    public ResponseEntity<List<String>> getAllCategories() {
        try {
            List<String> categories = productService.findAllCategories();
            return ResponseEntity.ok(categories);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Search products
    @GetMapping("/search")
    public ResponseEntity<List<Product>> searchProducts(@RequestParam String q) {
        try {
            List<Product> products = productRepository.findByNameContainingIgnoreCase(q);
            return ResponseEntity.ok(products);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Get featured products (limit 4 for homepage)
    @GetMapping("/featured")
    public ResponseEntity<List<Product>> getFeaturedProducts(@RequestParam(defaultValue = "4") int limit) {
        try {
            List<Product> products = productRepository.findFeaturedProducts();
            if (limit > 0 && products.size() > limit) {
                products = products.subList(0, limit);
            }
            return ResponseEntity.ok(products);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Create new product (Admin functionality)
    @PostMapping
    public ResponseEntity<Product> createProduct(@Valid @RequestBody Product product) {
        try {
            Product savedProduct = productRepository.save(product);
            return ResponseEntity.status(HttpStatus.CREATED).body(savedProduct);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Update product (Admin functionality)
    @PutMapping("/{id}")
    public ResponseEntity<Product> updateProduct(@PathVariable String id, @Valid @RequestBody Product productDetails) {
        try {
            Optional<Product> optionalProduct = productRepository.findById(id);
            if (optionalProduct.isPresent()) {
                Product product = optionalProduct.get();
                product.setName(productDetails.getName());
                product.setPrice(productDetails.getPrice());
                product.setOriginalPrice(productDetails.getOriginalPrice());
                product.setDescription(productDetails.getDescription());
                product.setCategory(productDetails.getCategory());
                product.setImageUrl(productDetails.getImageUrl());
                product.setRating(productDetails.getRating());
                product.setReviewCount(productDetails.getReviewCount());
                product.setIsNew(productDetails.getIsNew());
                product.setIsOnSale(productDetails.getIsOnSale());
                product.setStockQuantity(productDetails.getStockQuantity());
                product.setSizes(productDetails.getSizes());
                product.setColors(productDetails.getColors());
                product.setStorageOptions(productDetails.getStorageOptions());
                
                Product updatedProduct = productRepository.save(product);
                return ResponseEntity.ok(updatedProduct);
            } else {
                return ResponseEntity.notFound().build();
            }
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    // Delete product (Admin functionality)
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteProduct(@PathVariable String id) {
        try {
            if (productRepository.existsById(id)) {
                productRepository.deleteById(id);
                return ResponseEntity.noContent().build();
            } else {
                return ResponseEntity.notFound().build();
            }
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
}