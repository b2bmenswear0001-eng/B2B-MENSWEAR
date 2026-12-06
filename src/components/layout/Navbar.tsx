'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { formatThresholdRuleLabel } from '@/lib/geo';
import { 
  ShoppingBag, 
  Heart, 
  Search, 
  User, 
  Menu, 
  X, 
  ShieldCheck, 
  Truck, 
  RotateCcw,
  Sparkles,
  ChevronDown
} from 'lucide-react';

export const Navbar = () => {
  const pathname = usePathname();
  const { cartCount, wishlist, setIsCartOpen, setIsSearchOpen, user, isAdmin, shippingSettings, siteSettings, categories } = useStore();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoriesDropdownOpen, setCategoriesDropdownOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on page transition
  useEffect(() => {
    setMobileMenuOpen(false);
    setCategoriesDropdownOpen(false);
  }, [pathname]);

  const navLinks = [
    { label: 'Home', href: '/' },
    { label: 'Shop', href: '/shop' },
    { label: 'Categories', href: '/categories', hasDropdown: true },
    { label: 'New Arrivals', href: '/shop?filter=new' },
    { label: 'Best Sellers', href: '/shop?filter=bestseller' },
    { label: 'About Us', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ];

  const activeCats = categories.filter((c) => c.isActive !== false);
  const categorySublinks =
    activeCats.length > 0
      ? activeCats.map((c) => ({ name: c.name, href: `/shop?category=${c.slug}` }))
      : [
          { name: "Men's T-Shirts", href: '/shop?category=t-shirts' },
          { name: 'Shirts', href: '/shop?category=shirts' },
          { name: 'Casual Wear', href: '/shop?category=casual-wear' },
          { name: 'Formal Wear', href: '/shop?category=formal-wear' },
          { name: 'Jeans', href: '/shop?category=jeans' },
          { name: 'Trousers', href: '/shop?category=trousers' },
          { name: 'Hoodies', href: '/shop?category=hoodies' },
          { name: 'Jackets', href: '/shop?category=jackets' },
          { name: 'Traditional Wear', href: '/shop?category=traditional-wear' },
          { name: 'Accessories', href: '/shop?category=accessories' },
        ];

  return (
    <>
      {/* Top Announcement Bar */}
      <div className="bg-brand-black text-white text-xs py-2 px-4 border-b border-neutral-800 tracking-wider">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-1 sm:gap-4 font-medium">
          <div className="flex items-center space-x-2 text-center">
            <span className="bg-brand-red text-white text-[10px] uppercase font-bold px-2 py-0.5 tracking-widest">
              DELIVERY
            </span>
            <span>
              {shippingSettings.freeShippingEnabled
                ? formatThresholdRuleLabel(
                    shippingSettings.freeShippingThreshold,
                    shippingSettings.thresholdOperator
                  ).toUpperCase()
                : 'PIN-VERIFIED COURIER DELIVERY'}
              {' | '}
              IN-STORE SELF COLLECTION ({shippingSettings.pickupRadiusKm} KM)
            </span>
          </div>
          <div className="hidden md:flex items-center space-x-6 text-[11px] text-neutral-300">
            <Link href="/shipping-policy" className="flex items-center gap-1 hover:text-white transition-colors">
              <Truck className="w-3.5 h-3.5 text-brand-red" /> Shipping Policy
            </Link>
            <Link href="/returns-policy" className="flex items-center gap-1 hover:text-white transition-colors">
              <RotateCcw className="w-3.5 h-3.5 text-brand-red" />
              {siteSettings.returnWindowDays != null
                ? `${siteSettings.returnWindowDays}-Day Returns`
                : 'Returns Policy'}
            </Link>
            {isAdmin && (
              <Link href="/admin" className="text-neutral-400 hover:text-white transition-colors underline decoration-brand-red font-semibold">
                Admin Portal
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Sticky Navbar */}
      <header
        className={`sticky top-0 z-40 bg-white transition-all duration-300 ${
          isScrolled ? 'shadow-md border-b border-neutral-200 py-3' : 'py-4 border-b border-neutral-100'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 xl:px-8">
          <div className="flex items-center justify-between gap-2">
            {/* Brand Logo */}
            <Link href="/" className="flex items-center group shrink-0" aria-label="B2B MENSWEAR Home">
              <BrandLogo
                variant="light"
                className="h-[25px] sm:h-7 xl:h-8 w-auto shrink-0 transition-transform duration-200 group-hover:scale-[1.02]"
              />
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden lg:flex items-center space-x-2.5 xl:space-x-5">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;

                if (link.hasDropdown) {
                  return (
                    <div
                      key={link.label}
                      className="relative group"
                      onMouseEnter={() => setCategoriesDropdownOpen(true)}
                      onMouseLeave={() => setCategoriesDropdownOpen(false)}
                    >
                      <Link
                        href={link.href}
                        className={`text-[11px] xl:text-xs uppercase tracking-wider font-semibold whitespace-nowrap flex items-center gap-1 py-2 transition-colors ${
                          isActive ? 'text-brand-red' : 'text-brand-black hover:text-brand-red'
                        }`}
                      >
                        {link.label}
                        <ChevronDown className="w-3.5 h-3.5 transition-transform group-hover:rotate-180" />
                      </Link>

                      {/* Mega dropdown */}
                      {categoriesDropdownOpen && (
                        <div className="absolute top-full -left-12 w-64 bg-white border border-neutral-200 shadow-xl py-3 z-50 animate-fade-in">
                          <div className="px-4 py-1 border-b border-neutral-100 mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Shop by Department
                            </span>
                          </div>
                          {categorySublinks.map((cat) => (
                            <Link
                              key={cat.name}
                              href={cat.href}
                              className="block px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 hover:text-brand-red hover:pl-6 transition-all"
                            >
                              {cat.name}
                            </Link>
                          ))}
                          <div className="mt-2 pt-2 border-t border-neutral-100 px-4">
                            <Link
                              href="/categories"
                              className="text-[11px] font-bold text-brand-red hover:underline uppercase tracking-wider flex items-center justify-between"
                            >
                              View All {categorySublinks.length} Categories &rarr;
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={link.label}
                    href={link.href}
                    className={`text-[11px] xl:text-xs uppercase tracking-wider font-semibold whitespace-nowrap py-2 transition-colors relative ${
                      isActive ? 'text-brand-red' : 'text-brand-black hover:text-brand-red'
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-red"></span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Right Action Icons & Menu Button */}
            <div className="flex items-center space-x-0.5 sm:space-x-1.5 xl:space-x-2 shrink-0">
              {/* Search button */}
              <button
                onClick={() => setIsSearchOpen(true)}
                className="flex items-center justify-center min-h-10 min-w-9 sm:min-h-11 sm:min-w-11 p-1.5 sm:p-2 text-brand-black hover:text-brand-red transition-colors relative"
                aria-label="Search clothing"
                title="Search"
              >
                <Search className="w-5 h-5" />
              </button>

              {/* Wishlist Link */}
              <Link
                href="/account?tab=wishlist"
                className="p-2 text-brand-black hover:text-brand-red transition-colors relative hidden sm:block"
                aria-label="Wishlist"
                title="Wishlist"
              >
                <Heart className="w-5 h-5" />
                {wishlist.length > 0 && (
                  <span className="absolute top-1 right-1 bg-brand-red text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                    {wishlist.length}
                  </span>
                )}
              </Link>

              {/* Account Link */}
              <Link
                href="/account"
                className="flex items-center justify-center min-h-10 min-w-9 sm:min-h-11 sm:min-w-11 p-1.5 sm:p-2 text-brand-black hover:text-brand-red transition-colors relative"
                aria-label="My Account"
                title={user ? `Signed in as ${user.name}` : 'Login / Register'}
              >
                <User className="w-5 h-5" />
                {user && (
                  <span className="absolute bottom-1 right-1 w-2 h-2 bg-green-500 rounded-full ring-2 ring-white"></span>
                )}
              </Link>

              {/* Cart Drawer Trigger */}
              <button
                onClick={() => setIsCartOpen(true)}
                className="min-h-10 min-w-9 sm:min-h-11 sm:min-w-11 flex items-center justify-center gap-2 bg-brand-black text-white hover:bg-brand-red transition-colors px-2.5 sm:px-4 py-2 text-xs font-bold uppercase tracking-wider group"
                aria-label="Shopping Cart"
              >
                <div className="relative">
                  <ShoppingBag className="w-4 h-4" />
                  {cartCount > 0 && (
                    <span className="absolute -top-2 -right-2 bg-brand-red text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center group-hover:bg-white group-hover:text-brand-red">
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className="hidden sm:inline">Cart</span>
              </button>

              {/* Mobile Menu Trigger (Right Side) */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden flex items-center justify-center min-h-10 min-w-9 p-1.5 text-brand-black hover:text-brand-red transition-colors focus:outline-none"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-neutral-200 bg-white px-4 pt-3 pb-6 animate-fade-in shadow-xl">
            <div className="flex flex-col space-y-3">
              {navLinks.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`text-sm font-semibold tracking-wider uppercase py-2 border-b border-neutral-100 flex items-center justify-between ${
                    pathname === link.href ? 'text-brand-red font-bold' : 'text-brand-black'
                  }`}
                >
                  {link.label}
                  <span>&rarr;</span>
                </Link>
              ))}
              <div className="pt-2 flex flex-col space-y-2 text-xs font-semibold uppercase text-neutral-600">
                <Link href="/account?tab=orders" className="py-2 hover:text-brand-red flex justify-between">
                  <span>Track My Order</span>
                  <span>📦</span>
                </Link>
                <Link href="/account?tab=wishlist" className="py-2 hover:text-brand-red flex justify-between">
                  <span>Wishlist ({wishlist.length})</span>
                  <span>❤️</span>
                </Link>
                {isAdmin && (
                  <Link href="/admin" className="py-2 text-brand-red font-bold flex justify-between border-t border-neutral-100 pt-3">
                    <span>Admin Management Panel</span>
                    <span>⚙️</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  );
};
