/**
 * Reusable DOM selectors for the Tiendita app (PrimeNG).
 *
 * Prefers accessible roles first, then CSS classes, then Angular component
 * element selectors as last resort.
 * WARNING: The app currently has ZERO `data-testid` attributes in the main
 * UI (home, catalog, cart, etc.). Admin product-form has some (btn-save,
 * btn-cancel). Any test relying on data-testid will fail.
 */

// ---- Layout ----
export const header = 'app-header';
export const headerBrand = 'app-header a[href="/"]';
export const navProducts = 'app-header a[href="/productos"]';
export const navCart = 'app-header a[href="/carrito"]';
export const navAdmin = 'a[href="/admin"]';
export const cartBadge = 'app-cart-badge .count';
export const menuButton = 'app-header button:has([class*="menu"])';
export const hamburgerButton = 'app-header button.td-hamburger';
export const mobileMenuSearch = '[data-mobile-menu] input';

// ---- Product Cards (catalog + homepage) ----
export const productCard = 'article.td-card';
export const productCardName = 'article.td-card h3';
export const productCardPrice = 'article.td-card .td-price';
export const productCardImage = 'article.td-card img';

// ---- Product List (Catalog) ----
export const catalogTitle = 'h1';
export const filtersSidebar = 'aside.filters-sidebar';
export const categoryFilter = 'aside.filters-sidebar [role="combobox"]';
export const searchInput = 'app-search-bar input';
export const paginationContainer = 'p-paginator';

// ---- Product Detail ----
export const productTitle = 'h1.display, h1[data-testid="product-title"]';
export const productPrice = '.td-detail-price .td-price';
export const addToCartButton = 'button:has-text("Agregar"), button:has-text("Add to"), button[aria-label*="cart" i]';
export const productImage = 'img[alt]:not([alt=""]), .main-image img';

// ---- Cart ----
export const cartPage = '[data-testid="cart-page"]';
export const cartEmpty = '[data-testid="cart-empty"]';
export const cartTable = '[data-testid="cart-table"]';
export const cartCheckoutButton = '[data-testid="checkout-button"]';
export const cartItemRows = '[data-testid="cart-table"] .td-cart-line';
export const cartQty = '[data-testid="cart-table"] .td-cart-line .td-qty';
export const cartIncreaseButton = '[data-testid="cart-table"] .td-cart-line .td-qty button:last-child';

// ---- Checkout ----
export const checkoutPage = '[data-testid="checkout-page"]';
export const checkoutForm = '[data-testid="shipping-form"]';
export const confirmOrderButton = '[data-testid="confirm-button"] button';
export const inputName = '[data-testid="input-name"]';
export const inputAddress = '[data-testid="input-address"]';
export const inputCity = '[data-testid="input-city"]';
export const inputPhone = '[data-testid="input-phone"]';

// ---- Auth ----
export const loginForm = 'form';
export const loginEmailInput = 'input[type="email"]';
export const loginPasswordInput = 'input[type="password"]';
export const loginSubmitButton = 'button[type="submit"]';
export const loginError = '.text-red-600, .text-red-500, [class*="error"]';
export const registerLink = 'a[href="/register"]';
export const loginLink = 'a[href="/login"]';

// ---- Admin ----
export const adminDashboard = '[data-testid="dashboard-stats"]';
export const adminDashboardLoading = '[data-testid="dashboard-loading"]';
export const adminDashboardError = '[data-testid="dashboard-error"]';
export const adminDashboardRetry = '[data-testid="dashboard-retry"]';
export const adminProductsTable = '[data-testid="products-table"]';
export const adminNoProducts = '[data-testid="no-products"]';
export const adminProductsError = '[data-testid="products-error"]';
export const adminNewProductButton = '[data-testid="btn-new-product"]';

// ---- Orders ----
export const orderListPage = '[data-testid="order-list-page"]';
export const orderListEmpty = '[data-testid="order-list-empty"]';

// ---- Wishlist ----
export const wishlistEmpty = '[data-testid="wishlist-empty"]';
export const wishlistError = '[data-testid="wishlist-error"]';
export const wishlistBrowseButton = '[data-testid="btn-browse"]';

// ---- Snackbar / Toasts (PrimeNG Toast) ----
export const snackbar = 'p-toast, [role="alertdialog"]';
export const snackbarText = '[role="alertdialog"] .p-toast-message-text, [role="alertdialog"]';

// ---- Spinner / Loading (PrimeNG) ----
export const spinner = 'p-progressspinner, p-progressbar, [role="progressbar"]';
export const progressBar = 'p-progressbar';

// ---- Homepage ----
export const heroBanner = 'section.td-hero';
export const categoriesSection = 'section:has(.td-cats)';
export const featuredSection = 'section:has(.td-grid)';

// ---- Catalog ----
export const sortDropdown = 'select.td-select';
export const searchBar = 'app-search-bar input';

// ---- Product Detail ----
export const reviewSection = '#reviews, [data-testid="reviews-section"]';

// ---- Cart ----
export const removeItemButton = 'button.td-link-remove, button:has-text("Quitar"), button:has-text("Eliminar"), button:has-text("Remove"), [data-testid="btn-remove"]';

// ---- Checkout ----
export const orderConfirmation = '[data-testid="checkout-success-guest"]';
export const checkoutSuccessPage = '[data-testid="checkout-success-guest"]';
export const checkoutSuccessOrderId = '[data-testid="checkout-success-order-id"]';

// ---- Admin ----
export const adminProductForm = '[data-testid="product-form"]';
export const adminOrderStatusSelect = '[data-testid^="status-select-"]';
export const adminOrdersTable = '[data-testid="orders-table"]';
export const adminOrdersLoading = '[data-testid="orders-loading"]';
export const adminNoOrders = '[data-testid="no-orders"]';
export const adminSaveButton = '[data-testid="btn-save"]';
export const adminInputPrice = '[data-testid="input-price"]';
export const adminSelectCategory = '[data-testid="select-category"]';
export const adminInputBrand = '[data-testid="input-brand"]';

// ---- Language ----
export const languageSelect = 'button:has-text("ES"), button:has-text("EN"), button:has-text("SV")';
