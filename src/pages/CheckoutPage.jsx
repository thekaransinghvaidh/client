import React, { useState, useContext, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getAssetUrl } from '../api/api';
import { resolveProductImage } from '../utils/productImages';
import { CartContext } from '../context/CartContext';
import { AuthContext } from '../context/AuthContext';
import { ArrowRight, Lock, Loader2, CreditCard, Banknote } from 'lucide-react';
import SEO from '../components/seo/SEO';
import { metaPixelService } from '../services/metaPixel';

const CheckoutPage = () => {
    const { cartItems, getCartTotal, clearCart } = useContext(CartContext);
    const { userInfo, authLoading } = useContext(AuthContext);
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('COD'); // 'COD' or 'RAZORPAY'
    const [formError, setFormError] = useState('');
    const isRedirecting = useRef(false);

    const [form, setForm] = useState({
        name: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        postalCode: '',
        state: '',
        country: 'India',
    });

    useEffect(() => {
        if (userInfo) {
            setForm(prev => ({
                ...prev,
                name: userInfo.name || '',
                email: userInfo.email || '',
            }));
        }
    }, [userInfo]);

    // Track InitiateCheckout cleanly
    const hasTrackedCheckout = useRef(false);
    useEffect(() => {
        if (cartItems.length > 0 && !hasTrackedCheckout.current) {
            metaPixelService.trackInitiateCheckout(cartItems, getCartTotal());
            hasTrackedCheckout.current = true;
        }
    }, [cartItems, getCartTotal]);

    // Load Razorpay Script
    useEffect(() => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        document.body.appendChild(script);
        return () => {
            document.body.removeChild(script);
        };
    }, []);

    const total = getCartTotal();

    const handleChange = (e) => {
        if (formError) setFormError('');
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleRazorpayPayment = async (orderData) => {
        try {
            // Create Razorpay Order on server (send orderItems for server-side price verification)
            const { data: razorpayOrder } = await api.post('/payment/order', {
                amount: total,
                orderItems: orderData.orderItems
            });

            const options = {
                key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_live_SL5SABtfYmhkMp',
                amount: razorpayOrder.amount,
                currency: razorpayOrder.currency,
                name: 'The Karan Singh Vaidh',
                description: 'Payment for your order',
                order_id: razorpayOrder.id,
                handler: async function (response) {
                    try {
                        // Create the MongoDB order first (so we have a mongo_order_id)
                        const { data: createdOrder } = await api.post('/orders', {
                            ...orderData,
                            paymentMethod: 'Online Payment (Razorpay)',
                            isPaid: true,
                            paidAt: new Date(),
                            paymentResult: {
                                id: response.razorpay_payment_id,
                                status: 'success',
                                update_time: new Date().toISOString(),
                                email_address: form.email
                            }
                        });

                        // Verify Payment — pass mongo_order_id so backend auto-creates shipment
                        const { data: verifyData } = await api.post('/payment/verify', {
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                            mongo_order_id: createdOrder._id,
                        });

                        if (verifyData.success) {
                            // If shipment wasn't auto-created via verify, call create explicitly
                            if (!verifyData.shiprocket?.awb_code) {
                                try {
                                    await api.post('/shipment/create', {
                                        order_id: createdOrder._id,
                                        razorpay_payment_id: response.razorpay_payment_id,
                                    });
                                } catch (shipErr) {
                                    // Non-blocking: shipment failure never prevents order success
                                    console.warn('Shipment create call failed (non-blocking):', shipErr.message);
                                }
                            }

                            isRedirecting.current = true;
                            clearCart();
                            sessionStorage.setItem('lastOrder', JSON.stringify(createdOrder));
window.location.href = `/order-success?id=${createdOrder._id}`;
                        }
                    } catch (err) {
                        console.error('Payment/Order Error:', err);
                        alert('Payment verification failed. Please contact support.');
                    }
                },
                prefill: {
                    name: form.name,
                    email: form.email,
                    contact: form.phone
                },
                theme: {
                    color: '#065f46' // emerald-800
                }
            };

            if (!window.Razorpay) {
                throw new Error('Payment gateway is still loading. Please wait 2 seconds and try again.');
            }
            const rzp = new window.Razorpay(options);
            rzp.open();
        } catch (error) {
            console.error('Razorpay Error:', error);
            const errorMessage = error.response?.data?.message || error.message || 'Error initiating Razorpay payment. Please try again.';
            alert(errorMessage);
        } finally {
            if (!isRedirecting.current) setLoading(false);
        }
    };

    const placeOrderHandler = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setFormError('');

        const requiredFields = [
            { key: 'name', label: 'Full Name' },
            { key: 'phone', label: 'Phone Number' },
            { key: 'email', label: 'Email Address' },
            { key: 'address', label: 'Full Address' },
            { key: 'city', label: 'City' },
            { key: 'postalCode', label: 'Pincode' },
            { key: 'state', label: 'State' }
        ];

        for (const field of requiredFields) {
            if (!String(form[field.key] || '').trim()) {
                setFormError(`Please enter your ${field.label}.`);
                const el = document.querySelector(`[name="${field.key}"]`);
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el.focus();
                }
                return;
            }
        }

        setLoading(true);

        const orderData = {
            orderItems: cartItems.map(item => ({
                product: item.product,
                name: item.name,
                image: item.image,
                price: item.price,
                qty: item.qty,
                pack: {
                    name: item.pack?.name || 'Standard Pack',
                    medicines: item.pack?.medicines || [],
                }
            })),
            shippingAddress: {
                address: form.address,
                city: form.city,
                postalCode: form.postalCode,
                state: form.state,
                country: form.country,
                phone: form.phone,
                email: form.email,
                name: form.name
            },
            paymentMethod: paymentMethod === 'COD' ? 'COD' : 'Online Payment (Razorpay)',
            itemsPrice: total,
            taxPrice: 0,
            shippingPrice: 0,
            totalPrice: total,
        };

        if (paymentMethod === 'RAZORPAY') {
            await handleRazorpayPayment(orderData);
        } else {
            try {
                const { data: createdOrder } = await api.post('/orders', orderData);
                isRedirecting.current = true;
                clearCart();
                sessionStorage.setItem('lastOrder', JSON.stringify(createdOrder));
window.location.href = `/order-success?id=${createdOrder._id}`;
            } catch (error) {
                console.error(error);
                alert('Error placing order. Please try again.');
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        if (!isRedirecting.current && cartItems.length === 0) {
            window.location.href = '/cart';
        }
    }, [cartItems, navigate]);

    if (!isRedirecting.current && cartItems.length === 0) {
        return null;
    }

    return (
        <div className="bg-gray-50 min-h-screen py-10">
            <SEO 
                title="Secure Checkout | Complete Your Order - Karan Singh Vaidh" 
                description="Finalize your order of authentic Ayurvedic products. Secure payment and fast shipping for natural remedies from Karan Singh Vaidh."
            />
            <div className="container mx-auto px-4 max-w-4xl">
                <h1 className="text-3xl font-bold text-gray-800 mb-8 font-serif">Checkout</h1>

                <div className="flex flex-col md:flex-row gap-8">

                    {/* Address Form */}
                    <div className="flex-1 bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-fit">
                        <h2 className="text-xl font-bold text-gray-800 mb-4">Shipping Details</h2>
                        <form id="checkout-form" onSubmit={placeOrderHandler} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Full Name</label>
                                    <input required type="text" name="name" value={form.name} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Phone Number</label>
                                    <input required type="tel" name="phone" value={form.phone} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Email Address</label>
                                <input required type="email" name="email" value={form.email} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Full Address (House No, Street, Area)</label>
                                <textarea required name="address" rows="2" value={form.address} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500"></textarea>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">City</label>
                                    <input required type="text" name="city" value={form.city} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Pincode</label>
                                    <input required type="text" name="postalCode" value={form.postalCode} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">State</label>
                                <input required type="text" name="state" value={form.state} onChange={handleChange} className="w-full px-4 py-2 mt-1 border rounded-lg focus:ring-emerald-500" placeholder="e.g. Haryana, Delhi, Mumbai" />
                            </div>
                        </form>
                    </div>

                    {/* Order Summary */}
                    <div className="md:w-80">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 sticky top-24">
                            <h3 className="font-bold text-gray-800 mb-4 text-lg">Your Order</h3>

                            <div className="space-y-3 mb-6 max-h-64 overflow-y-auto pr-2">
                                {cartItems.map((item, i) => (
                                    <div key={i} className="flex gap-3 text-sm">
                                        <div className="relative w-12 h-12 flex-shrink-0">
                                            <img src={resolveProductImage(item)} alt="" className="w-full h-full object-cover rounded" />
                                            <span className="absolute -top-2 -right-2 bg-gray-500 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full">{item.qty}</span>
                                        </div>
                                        <div className="flex-1">
                                            <div className="font-medium text-gray-800 line-clamp-1">{item.name}</div>
                                            <div className="text-gray-500 text-xs">{item.pack?.name || 'Standard Pack'}</div>
                                        </div>
                                        <div className="font-medium text-gray-900">₹{item.price * item.qty}</div>
                                    </div>
                                ))}
                            </div>

                            <div className="border-t border-gray-100 pt-4 mb-6 text-sm space-y-2">
                                <div className="flex justify-between font-bold text-lg text-gray-900 border-t pt-2 mt-2">
                                    <span>Total Amount</span>
                                    <span>₹{total}</span>
                                </div>
                            </div>

                            {/* Payment Method Selection */}
                            <div className="mb-6">
                                <h4 className="font-bold text-gray-800 text-sm mb-3">Select Payment Method</h4>
                                <div className="space-y-2">
                                    <label
                                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${paymentMethod === 'RAZORPAY' ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' : 'bg-gray-50 border-gray-200'}`}
                                        onClick={() => setPaymentMethod('RAZORPAY')}
                                    >
                                        <input type="radio" name="payment" checked={paymentMethod === 'RAZORPAY'} readOnly className="hidden" />
                                        <CreditCard size={18} className={paymentMethod === 'RAZORPAY' ? 'text-emerald-600' : 'text-gray-400'} />
                                        <div>
                                            <p className={`text-sm font-bold ${paymentMethod === 'RAZORPAY' ? 'text-emerald-900' : 'text-gray-700'}`}>Online Payment</p>
                                            <p className="text-[10px] text-gray-500">Pay via Razorpay / Cards / UPI</p>
                                        </div>
                                    </label>

                                    <label
                                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${paymentMethod === 'COD' ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' : 'bg-gray-50 border-gray-200'}`}
                                        onClick={() => setPaymentMethod('COD')}
                                    >
                                        <input type="radio" name="payment" checked={paymentMethod === 'COD'} readOnly className="hidden" />
                                        <Banknote size={18} className={paymentMethod === 'COD' ? 'text-emerald-600' : 'text-gray-400'} />
                                        <div>
                                            <p className={`text-sm font-bold ${paymentMethod === 'COD' ? 'text-emerald-900' : 'text-gray-700'}`}>Cash on Delivery</p>
                                            <p className="text-[10px] text-gray-500">Pay when you receive</p>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            {formError && (
                                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-lg">
                                    {formError}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={placeOrderHandler}
                                disabled={loading || authLoading}
                                className={`w-full bg-emerald-800 text-white py-4 rounded-lg font-bold hover:bg-emerald-900 transition flex items-center justify-center gap-2 cursor-pointer relative z-10 ${loading || authLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 size={20} className="animate-spin" /> Processing...
                                    </>
                                ) : (paymentMethod === 'COD' ? 'Place Order' : 'Pay & Place Order')} <Lock size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CheckoutPage;
