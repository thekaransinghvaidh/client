import React, { createContext, useState, useEffect } from 'react';

export const CartContext = createContext();

export const CartProvider = ({ children }) => {
    const [cartItems, setCartItems] = useState(() => {
        console.log('[Cart] Cart hydration started');
        try {
            const storedCart = localStorage.getItem('cartItems');
            if (storedCart) {
                console.log('[Cart] Cart restored from storage');
                return JSON.parse(storedCart);
            }
            return [];
        } catch (error) {
            console.error('Error parsing cart from localStorage:', error);
            return [];
        }
    });

    // Save cart to local storage whenever it changes
    // We don't need the first mount effect anymore

    // Save cart to local storage whenever it changes
    useEffect(() => {
        localStorage.setItem('cartItems', JSON.stringify(cartItems));
    }, [cartItems]);

    const addToCart = (product, selectedPack, qty = 1) => {
        setCartItems((prevItems) => {
            // Check if item with same product ID AND same pack name exists
            const existItem = prevItems.find((x) => x.product === product._id && x.pack?.name === selectedPack?.name);

            const nextItems = existItem
                ? prevItems.map((x) =>
                    x.product === product._id && x.pack?.name === selectedPack?.name
                        ? { ...x, qty: x.qty + qty }
                        : x
                )
                : [...prevItems, {
                    product: product._id,
                    name: product.name,
                    category: typeof product.category === 'object' ? product.category.name : (product.category || 'Ayurvedic Products'),
                    image: product.image,
                    price: selectedPack.sellingPrice, // Use pack price
                    pack: selectedPack,
                    qty
                }];

            try {
                localStorage.setItem('cartItems', JSON.stringify(nextItems));
            } catch (e) {
                console.error('Error saving cart to localStorage:', e);
            }
            return nextItems;
        });
    };

    const removeFromCart = (productId, packName) => {
        setCartItems((prevItems) => {
            const nextItems = prevItems.filter((x) => !(x.product === productId && x.pack?.name === packName));
            try { localStorage.setItem('cartItems', JSON.stringify(nextItems)); } catch {}
            return nextItems;
        });
    };

    const updateQty = (productId, packName, qty) => {
        setCartItems((prevItems) => {
            const nextItems = prevItems.map(x => (x.product === productId && x.pack?.name === packName) ? { ...x, qty: Number(qty) } : x);
            try { localStorage.setItem('cartItems', JSON.stringify(nextItems)); } catch {}
            return nextItems;
        });
    }

    const clearCart = () => {
        try { localStorage.setItem('cartItems', JSON.stringify([])); } catch {}
        setCartItems([]);
    };

    const getCartTotal = () => {
        return cartItems.reduce((acc, item) => acc + item.qty * item.price, 0);
    };

    return (
        <CartContext.Provider value={{ cartItems, addToCart, removeFromCart, updateQty, clearCart, getCartTotal }}>
            {children}
        </CartContext.Provider>
    );
};
