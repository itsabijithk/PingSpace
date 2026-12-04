const jwt=require('jsonwebtoken');const User=require('../models/User');
async function protect(req,res,next){try{const header=req.headers.authorization||'';if(!header.startsWith('Bearer '))return res.status(401).json({message:'Authentication required'});const {id}=jwt.verify(header.slice(7),process.env.JWT_SECRET);const user=await User.findById(id);if(!user)return res.status(401).json({message:'Account no longer exists'});req.user=user;next();}catch(e){return res.status(401).json({message:'Invalid or expired session'});}}
module.exports=protect;
