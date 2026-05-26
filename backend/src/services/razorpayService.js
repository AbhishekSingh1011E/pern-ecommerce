const Razorpay = require('razorpay');
const { query } = require('../../config/db');
const crypto = require('crypto');

const razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
})
const createRazorpayOrder = async (amountInRupees , receipt) => {
    const options = {
        amount: Math.round(amountInRupees *100),
         currency: "INR",
            receipt,

    }
    return await razorpay.orders.create(options);
}

const verifySignature = ({ razorpay_order_id, razorpay_payment_id, razorpay_signature}) => {
    const body = `${razorpay_order_id}|${razorpay_payment_id}` ;
    const expectedSignature = crypto
    .createHmac('sha256',process.env.RAZORPAY_KEY_SECRET)
    .update(body.toString())
    .digest('hex');

     return  crypto.timingSafeEqual(
               Buffer.from(expectedSignature),
               Buffer.from(razorpay_signature)
     );
}
  module.exports = {
    createRazorpayOrder, verifySignature
  }
