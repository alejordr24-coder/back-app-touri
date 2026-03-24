import express , {Router}from 'express'
import {ping} from '../controlers/pingControler.js'
import { register, login, verifyToken, getProfile } from '../controlers/authControler.js'
import { googleLogin, googleCallback, googleSuccess } from '../controlers/googleAuthControler.js'
import { requireBusiness, requireClient } from '../middleware/roleMiddleware.js'
import { createService, getMyServices, updateService, deleteService, getAllServices, getServiceById } from '../controlers/servicesControler.js'
import { createReview, getServiceReviews, getMyReviews, updateReview, deleteReview } from '../controlers/reviewsControler.js'
import { createReservation, getMyReservations, getServiceReservations, updateReservationStatus } from '../controlers/reservationsControler.js'
import { addSocialMedia, getBusinessSocialMedia, updateSocialMedia, deleteSocialMedia, getPublicSocialMedia } from '../controlers/socialMediaControler.js'
import { requireAdmin } from '../middleware/adminMiddleware.js'
import { 
    getAdminDashboard, 
    getAllBusinesses, 
    getBusinessById, 
    updateBusinessStatus, 
    deleteBusiness,
    getAdminInventory,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    getAllUsers,
    deleteUser
} from '../controlers/adminControler.js'
import { 
    getAdminDashboard as getDashboardStats,
    getRevenueDetails,
    getBusinessStats,
    updateDashboardStats
} from '../controlers/adminDashboardControler.js'
import {
    getAdminProfile,
    getAdminInventory as getInventory,
    addInventoryItem as addInventory,
    updateInventoryItem as updateInventory,
    deleteInventoryItem as deleteInventory,
    getAppPayments,
    createAppPayment,
    updatePaymentStatus,
    getSystemSettings,
    updateSystemSetting,
    getAdminActions
} from '../controlers/adminCrudControler.js'
import { createPayPalOrder, capturePayPalPayment, getPayPalOrderDetails, refundPayPalPayment, getUserPayments } from '../controlers/paypalControler.js'
import { 
    createBankTransferPayment, 
    confirmBankTransferPayment, 
    rejectBankTransferPayment, 
    getPendingBankTransfers, 
    getBankAccounts, 
    getBankTransferPaymentDetails 
} from '../controlers/bankTransferControler.js'
import { 
    createBankTransferPayment as createBankTransferPaymentImproved,
    confirmBankTransferPayment as confirmBankTransferPaymentImproved,
    rejectBankTransferPayment as rejectBankTransferPaymentImproved,
    getPendingBankTransfers as getPendingBankTransfersImproved,
    getPaymentMethods,
    getExchangeRates
} from '../controlers/bankTransferControlerImproved.js'
import { 
    addBusinessBankAccount,
    getBusinessBankAccounts,
    getBusinessAvailableAccounts,
    createBusinessPayment,
    confirmBusinessPayment,
    rejectBusinessPayment,
    getBusinessPayments
} from '../controlers/businessPaymentControler.js'
import { 
    createPaymentIntent,
    confirmStripePayment,
    stripeWebhook,
    getPaymentMethods as getStripePaymentMethods,
    refundStripePayment,
    getStripePaymentDetails
} from '../controlers/stripeControler.js'
import { 
    createBinancePayment,
    verifyBinancePayment,
    binanceWebhook,
    refundBinancePayment,
    getBinancePaymentDetails,
    getSupportedCryptocurrencies
} from '../controlers/binanceControler.js'
const rout = Router();

// 🔔 PING
rout.post('/ping',ping);
rout.post('/ping/business',ping);
rout.post('/auth/register', register);
rout.post('/auth/login', login);
rout.get('/auth/profile', verifyToken, getProfile);

// 🔐 LOGIN CON GOOGLE
rout.get('/auth/google', googleLogin);                    // Iniciar login con Google
rout.get('/auth/google/callback', googleCallback);           // Callback de Google
rout.get('/auth/google/success', googleSuccess);           // Éxito - devuelve token

// Endpoints específicos para roles
rout.get('/business/dashboard', requireBusiness, getProfile);
rout.get('/client/dashboard', requireClient, getProfile);

// 🔥 CRUD DE SERVICIOS - SOLO EMPRESAS
rout.post('/business/services', requireBusiness, createService);           // Crear servicio
rout.get('/business/services', requireBusiness, getMyServices);            // Ver mis servicios
rout.put('/business/services/:id', requireBusiness, updateService);       // Editar servicio
rout.delete('/business/services/:id', requireBusiness, deleteService);    // Eliminar servicio

// 👀 VER SERVICIOS - PARA CLIENTES Y TODOS
rout.get('/services', getAllServices);                                     // Ver todos los servicios
rout.get('/services/:id', getServiceById);                                 // Ver detalle de servicio

// ⭐ SISTEMA DE RESEÑAS
rout.post('/reviews', requireClient, createReview);                    // Crear reseña (clientes)
rout.get('/services/:service_id/reviews', getServiceReviews);         // Ver reseñas de servicio
rout.get('/client/reviews', requireClient, getMyReviews);            // Ver mis reseñas (clientes)
rout.put('/reviews/:id', requireClient, updateReview);              // Editar reseña (clientes)
rout.delete('/reviews/:id', requireClient, deleteReview);           // Eliminar reseña (clientes)

// 📅 SISTEMA DE RESERVAS
rout.post('/reservations', requireClient, createReservation);          // Crear reserva (clientes)
rout.get('/client/reservations', requireClient, getMyReservations);   // Ver mis reservas (clientes)
rout.get('/business/reservations', requireBusiness, getServiceReservations); // Ver reservas de mis servicios (empresas)
rout.put('/reservations/:id', verifyToken, updateReservationStatus); // Actualizar estado (ambos)

// 📱 SISTEMA DE REDES SOCIALES
rout.post('/business/:business_id/socialmedia', requireBusiness, addSocialMedia);           // Agregar red social
rout.get('/business/:business_id/socialmedia', requireBusiness, getBusinessSocialMedia);     // Ver mis redes sociales
rout.put('/business/:business_id/socialmedia/:platform', requireBusiness, updateSocialMedia); // Editar red social
rout.delete('/business/:business_id/socialmedia/:platform', requireBusiness, deleteSocialMedia); // Eliminar red social
rout.get('/public/business/:business_id/socialmedia', getPublicSocialMedia);               // Ver redes sociales públicas

// 🔧 PANEL DE ADMINISTRACIÓN
rout.get('/admin/dashboard', requireAdmin, getAdminDashboard);                              // Dashboard con estadísticas
rout.get('/admin/dashboard/stats', requireAdmin, getDashboardStats);                        // Estadísticas completas
rout.get('/admin/revenue-details', requireAdmin, getRevenueDetails);                        // Detalles de recaudación
rout.get('/admin/business-stats', requireAdmin, getBusinessStats);                          // Estadísticas de negocios
rout.post('/admin/dashboard/update-stats', requireAdmin, updateDashboardStats);             // Actualizar estadísticas

// 🏢 GESTIÓN DE NEGOCIOS (ADMIN)
rout.get('/admin/businesses', requireAdmin, getAllBusinesses);                              // Ver todos los negocios
rout.get('/admin/businesses/:business_id', requireAdmin, getBusinessById);                 // Ver detalle de negocio
rout.put('/admin/businesses/:business_id/status', requireAdmin, updateBusinessStatus);      // Verificar/Desverificar negocio
rout.delete('/admin/businesses/:business_id', requireAdmin, deleteBusiness);                // Eliminar negocio

// 📦 GESTIÓN DE INVENTARIO (ADMIN)
rout.get('/admin/inventory', requireAdmin, getAdminInventory);                              // Ver inventario
rout.post('/admin/inventory', requireAdmin, addInventoryItem);                              // Agregar item al inventario
rout.put('/admin/inventory/:item_id', requireAdmin, updateInventoryItem);                   // Actualizar item
rout.delete('/admin/inventory/:item_id', requireAdmin, deleteInventoryItem);                // Eliminar item

// 👥 GESTIÓN DE USUARIOS (ADMIN)
rout.get('/admin/users', requireAdmin, getAllUsers);                                       // Ver todos los usuarios
rout.delete('/admin/users/:user_id', requireAdmin, deleteUser);                            // Eliminar usuario

// � PERFIL Y CRUD COMPLETO DEL ADMIN
rout.get('/admin/profile', requireAdmin, getAdminProfile);                                  // Perfil del admin
rout.get('/admin/inventory-crud', requireAdmin, getInventory);                             // Inventario CRUD
rout.post('/admin/inventory-crud', requireAdmin, addInventory);                            // Agregar item CRUD
rout.put('/admin/inventory-crud/:item_id', requireAdmin, updateInventory);                 // Actualizar item CRUD
rout.delete('/admin/inventory-crud/:item_id', requireAdmin, deleteInventory);              // Eliminar item CRUD

// 💳 CONTROL DE PAGOS DE LA APP (ADMIN PAGA)
rout.get('/admin/app-payments', requireAdmin, getAppPayments);                             // Ver pagos de la app
rout.post('/admin/app-payments', requireAdmin, createAppPayment);                          // Crear pago de la app
rout.put('/admin/app-payments/:payment_id/status', requireAdmin, updatePaymentStatus);     // Actualizar estado de pago

// ⚙️ CONFIGURACIÓN DEL SISTEMA
rout.get('/admin/settings', requireAdmin, getSystemSettings);                              // Ver configuración
rout.put('/admin/settings', requireAdmin, updateSystemSetting);                            // Actualizar configuración

// 📋 HISTORIAL DE ACCIONES
rout.get('/admin/actions', requireAdmin, getAdminActions);                                  // Ver historial de acciones

// �💳 SISTEMA DE PAGOS PAYPAL
rout.post('/paypal/create-order', verifyToken, createPayPalOrder);                        // Crear orden de pago
rout.post('/paypal/capture-payment', verifyToken, capturePayPalPayment);                   // Capturar pago
rout.get('/paypal/orders/:orderID', verifyToken, getPayPalOrderDetails);                 // Ver detalles de orden
rout.post('/paypal/refund/:payment_id', verifyToken, refundPayPalPayment);               // Reembolsar pago
rout.get('/client/payments', verifyToken, getUserPayments);                               // Ver historial de pagos

// 🏦 SISTEMA DE PAGOS POR TRANSFERENCIA BANCARIA
rout.post('/bank-transfer/create', verifyToken, createBankTransferPayment);              // Iniciar pago por transferencia
rout.get('/bank-accounts', getBankAccounts);                                              // Ver cuentas disponibles
rout.get('/bank-transfer/:payment_id', verifyToken, getBankTransferPaymentDetails);      // Ver detalles de pago

// 🏦 ADMIN - GESTIÓN DE TRANSFERENCIAS
rout.get('/admin/bank-transfers/pending', requireAdmin, getPendingBankTransfers);          // Ver pagos pendientes
rout.post('/admin/bank-transfers/:payment_id/confirm', requireAdmin, confirmBankTransferPayment); // Confirmar pago
rout.post('/admin/bank-transfers/:payment_id/reject', requireAdmin, rejectBankTransferPayment);   // Rechazar pago

// 🏦 SISTEMA MEJORADO - VENEZUELA (USD/VES)
rout.get('/exchange-rates', getExchangeRates);                                            // Obtener tasas de cambio
rout.get('/payment-methods', getPaymentMethods);                                          // Ver métodos disponibles
rout.post('/bank-transfer/create-improved', verifyToken, createBankTransferPaymentImproved); // Pago mejorado
rout.post('/admin/bank-transfers/:payment_id/confirm-improved', requireAdmin, confirmBankTransferPaymentImproved); // Confirmación mejorada
rout.post('/admin/bank-transfers/:payment_id/reject-improved', requireAdmin, rejectBankTransferPaymentImproved); // Rechazo mejorado
rout.get('/admin/bank-transfers/pending-improved', requireAdmin, getPendingBankTransfersImproved); // Pendientes mejorados

// 💼 SISTEMA DE PAGOS DE EMPRESAS
rout.post('/business/bank-accounts', requireBusiness, addBusinessBankAccount);              // Agregar cuenta bancaria
rout.get('/business/bank-accounts', requireBusiness, getBusinessBankAccounts);              // Ver mis cuentas bancarias
rout.get('/public/business/:business_id/accounts', getBusinessAvailableAccounts);           // Ver cuentas disponibles (clientes)
rout.post('/business/payments', verifyToken, createBusinessPayment);                      // Pagar a empresa
rout.post('/business/payments/:payment_id/confirm', requireBusiness, confirmBusinessPayment); // Empresa confirma pago
rout.post('/business/payments/:payment_id/reject', requireBusiness, rejectBusinessPayment); // Empresa rechaza pago
rout.get('/business/payments', requireBusiness, getBusinessPayments);                     // Ver pagos recibidos

// 💳 SISTEMA DE PAGOS STRIPE (VISA/MASTERCARD)
rout.post('/stripe/create-payment-intent', verifyToken, createPaymentIntent);              // Crear intención de pago
rout.post('/stripe/confirm-payment', verifyToken, confirmStripePayment);                  // Confirmar pago
rout.post('/stripe/webhook', stripeWebhook);                                           // Webhook de Stripe
rout.get('/stripe/payment-methods', getStripePaymentMethods);                            // Ver métodos de pago
rout.post('/stripe/refund/:payment_id', verifyToken, refundStripePayment);              // Reembolsar pago
rout.get('/stripe/payments/:payment_id', verifyToken, getStripePaymentDetails);          // Ver detalles de pago

// 💰 SISTEMA DE PAGOS BINANCE (CRYPTO)
rout.post('/binance/create-payment', verifyToken, createBinancePayment);                // Crear pago Binance
rout.get('/binance/verify/:order_id', verifyToken, verifyBinancePayment);               // Verificar pago
rout.post('/binance/webhook', binanceWebhook);                                         // Webhook de Binance
rout.get('/binance/cryptocurrencies', getSupportedCryptocurrencies);                    // Ver criptomonedas
rout.post('/binance/refund/:payment_id', verifyToken, refundBinancePayment);            // Reembolsar pago
rout.get('/binance/payments/:payment_id', verifyToken, getBinancePaymentDetails);        // Ver detalles de pago

export default rout;