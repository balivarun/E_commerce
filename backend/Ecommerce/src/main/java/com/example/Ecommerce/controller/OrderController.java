package com.example.Ecommerce.controller;

import com.example.Ecommerce.entity.Order;
import com.example.Ecommerce.entity.OrderItem;
import com.example.Ecommerce.entity.User;
import com.example.Ecommerce.entity.Product;
import com.example.Ecommerce.repository.OrderRepository;
import com.example.Ecommerce.repository.ProductRepository;
import com.example.Ecommerce.service.RazorpayService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/")
public class OrderController {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private RazorpayService razorpayService;

    // Create Razorpay order
    @PostMapping("/create-order")
    public ResponseEntity<?> createOrder(
            @RequestBody Map<String, Object> orderRequest,
            Authentication authentication) {
        try {
            String currency = (String) orderRequest.getOrDefault("currency", "INR");
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> items = (List<Map<String, Object>>) orderRequest.get("orderItems");
            if (items == null || items.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Your cart is empty"));
            }

            List<OrderItem> orderItems = new java.util.ArrayList<>();
            Map<String, Integer> requestedStock = new HashMap<>();
            double subtotal = 0;
            for (Map<String, Object> item : items) {
                String productId = String.valueOf(item.get("productId"));
                int quantity = ((Number) item.get("quantity")).intValue();
                if (quantity < 1) return ResponseEntity.badRequest().body(Map.of("error", "Invalid product quantity"));
                Product product = productRepository.findById(productId).orElse(null);
                if (product == null) return ResponseEntity.badRequest().body(Map.of("error", "A product in your cart is no longer available"));
                requestedStock.merge(productId, quantity, Integer::sum);
                if (requestedStock.get(productId) > (product.getStockQuantity() == null ? 0 : product.getStockQuantity())) {
                    return ResponseEntity.badRequest().body(Map.of("error", product.getName() + " does not have enough stock"));
                }

                OrderItem orderItem = new OrderItem();
                orderItem.setProductId(productId);
                orderItem.setProductName(product.getName());
                orderItem.setQuantity(quantity);
                orderItem.setPrice(product.getPrice());
                orderItem.setVariantLabel(Objects.toString(item.get("variantLabel"), ""));
                orderItems.add(orderItem);
                subtotal += product.getPrice() * quantity;
            }

            String shippingAddress = Objects.toString(orderRequest.get("shippingAddress"), "").trim();
            if (shippingAddress.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Select or add a delivery address"));
            }

            String couponCode = Objects.toString(orderRequest.get("couponCode"), "").trim().toUpperCase();
            double discount = 0;
            if (!couponCode.isBlank()) {
                if ("WELCOME10".equals(couponCode)) discount = Math.min(subtotal * 0.10, 500);
                else if ("SAVE200".equals(couponCode) && subtotal >= 1500) discount = 200;
                else return ResponseEntity.badRequest().body(Map.of("error", "Coupon is invalid or does not meet its minimum spend"));
            }

            double discountedSubtotal = Math.max(0, subtotal - discount);
            double tax = Math.round(discountedSubtotal * 0.18 * 100.0) / 100.0;
                String shippingState = Objects.toString(orderRequest.get("shippingState"), "").trim();
                boolean remoteLocation = Set.of("Arunachal Pradesh", "Assam", "Manipur", "Meghalaya", "Mizoram",
                    "Nagaland", "Sikkim", "Tripura", "Jammu and Kashmir", "Ladakh",
                    "Andaman and Nicobar Islands", "Lakshadweep").contains(shippingState);
                double freeShippingThreshold = remoteLocation ? 1999 : 999;
                double shipping = discountedSubtotal >= freeShippingThreshold ? 0 : remoteLocation ? 149 : 79;
            double amount = Math.round((discountedSubtotal + tax + shipping) * 100.0) / 100.0;

            // Create order in Razorpay
            Map<String, Object> razorpayOrder = razorpayService.createOrder(amount, currency);

            // Save order in database
            Order order = new Order();
            order.setRazorpayOrderId((String) razorpayOrder.get("id"));
            order.setTotalAmount(amount);
            order.setCurrency(currency);
            order.setStatus(Order.OrderStatus.CREATED);
            order.setOrderItems(orderItems);
            order.setShippingAddress(shippingAddress);
            order.setCouponCode(couponCode.isBlank() ? null : couponCode);
            order.setDiscountAmount(discount);
            order.setTaxAmount(tax);
            order.setShippingAmount(shipping);

            // Link order to authenticated user if logged in
            if (authentication != null && authentication.getPrincipal() instanceof User) {
                User user = (User) authentication.getPrincipal();
                order.setUserId(user.getId());
                order.setCustomerEmail(user.getEmail());
                order.setCustomerName(user.getName());
            }

            orderRepository.save(order);

            razorpayOrder.put("subtotal", subtotal);
            razorpayOrder.put("discount", discount);
            razorpayOrder.put("tax", tax);
            razorpayOrder.put("shipping", shipping);

            return ResponseEntity.ok(razorpayOrder);
        } catch (Exception e) {
            Map<String, Object> errorResponse = new HashMap<>();
            errorResponse.put("error", "Failed to create order: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
        }
    }

    // Verify payment
    @PostMapping("/verify-payment")
    public ResponseEntity<Map<String, Object>> verifyPayment(
            @RequestBody Map<String, String> paymentDetails) {
        try {
            String orderId = paymentDetails.get("orderId");
            String paymentId = paymentDetails.get("paymentId");
            String signature = paymentDetails.get("signature");

            boolean isValidSignature = razorpayService.verifyPaymentSignature(orderId, paymentId, signature);

            Map<String, Object> response = new HashMap<>();

            if (isValidSignature) {
                Order order = orderRepository.findByRazorpayOrderId(orderId)
                        .orElseThrow(() -> new RuntimeException("Order not found"));

                if (order.getStatus() != Order.OrderStatus.CREATED) {
                    return ResponseEntity.badRequest().body(Map.of("success", false, "message", "This order has already been processed"));
                }

                Map<String, Integer> quantities = new HashMap<>();
                if (order.getOrderItems() != null) {
                    for (OrderItem item : order.getOrderItems()) quantities.merge(item.getProductId(), item.getQuantity(), Integer::sum);
                }
                for (Map.Entry<String, Integer> entry : quantities.entrySet()) {
                    Product product = productRepository.findById(entry.getKey()).orElse(null);
                    if (product == null || product.getStockQuantity() == null || product.getStockQuantity() < entry.getValue()) {
                        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "message", "Product stock changed during payment. Contact support for a refund."));
                    }
                }
                quantities.forEach((productId, quantity) -> productRepository.findById(productId).ifPresent(product -> {
                    product.setStockQuantity(product.getStockQuantity() - quantity);
                    productRepository.save(product);
                }));

                order.setRazorpayPaymentId(paymentId);
                order.setRazorpaySignature(signature);
                order.setStatus(Order.OrderStatus.PROCESSING);
                order.setUpdatedAt(java.time.LocalDateTime.now());
                orderRepository.save(order);

                response.put("success", true);
                response.put("message", "Payment verified successfully");
                response.put("orderId", order.getId());

                return ResponseEntity.ok(response);
            } else {
                Order order = orderRepository.findByRazorpayOrderId(orderId).orElse(null);
                if (order != null) {
                    order.setStatus(Order.OrderStatus.FAILED);
                    orderRepository.save(order);
                }

                response.put("success", false);
                response.put("message", "Payment verification failed");
                return ResponseEntity.badRequest().body(response);
            }
        } catch (Exception e) {
            Map<String, Object> errorResponse = new HashMap<>();
            errorResponse.put("success", false);
            errorResponse.put("message", "Payment verification error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
        }
    }

    // Get order by ID
    @GetMapping("/orders/{id}")
    public ResponseEntity<Order> getOrder(@PathVariable String id) {
        try {
            return orderRepository.findById(id)
                    .map(ResponseEntity::ok)
                    .orElse(ResponseEntity.notFound().build());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    // Get orders by email
    @GetMapping("/orders")
    public ResponseEntity<Object> getOrdersByEmail(@RequestParam String email) {
        try {
            return ResponseEntity.ok(
                    orderRepository.findByCustomerEmailOrderByCreatedAtDesc(email));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    // Get orders for the authenticated user
    @GetMapping("/my-orders")
    public ResponseEntity<Object> getMyOrders(Authentication authentication) {
        try {
            if (authentication == null || !(authentication.getPrincipal() instanceof User)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
            }
            User user = (User) authentication.getPrincipal();
            return ResponseEntity.ok(
                    orderRepository.findByUserIdOrderByCreatedAtDesc(user.getId()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    // Update shipment information (admin only)
    @PutMapping("/orders/{id}/shipment")
    public ResponseEntity<Object> updateShipment(
            @PathVariable String id,
            @RequestBody Map<String, Object> shipment,
            Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)
                || !"ADMIN".equalsIgnoreCase(user.getRole())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Admin access required"));
        }

        Order order = orderRepository.findById(id).orElse(null);
        if (order == null) {
            return ResponseEntity.notFound().build();
        }

        try {
            String statusValue = (String) shipment.get("status");
            Order.OrderStatus status = Order.OrderStatus.valueOf(statusValue.toUpperCase());
            order.setStatus(status);

            if (shipment.get("trackingNumber") != null) {
                order.setTrackingNumber(shipment.get("trackingNumber").toString());
            }
            if (shipment.get("carrier") != null) {
                order.setCarrier(shipment.get("carrier").toString());
            }
            if (status == Order.OrderStatus.SHIPPED || status == Order.OrderStatus.OUT_FOR_DELIVERY) {
                order.setShippedAt(java.time.LocalDateTime.now());
            }
            if (status == Order.OrderStatus.DELIVERED) {
                order.setDeliveredAt(java.time.LocalDateTime.now());
            }
            if (shipment.get("estimatedDeliveryDays") != null) {
                int days = ((Number) shipment.get("estimatedDeliveryDays")).intValue();
                order.setEstimatedDelivery(java.time.LocalDateTime.now().plusDays(Math.max(days, 1)));
            }

            order.setUpdatedAt(java.time.LocalDateTime.now());
            orderRepository.save(order);
            return ResponseEntity.ok(order);
        } catch (IllegalArgumentException | NullPointerException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid shipment status"));
        }
    }
}
