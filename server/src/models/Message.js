const mongoose=require('mongoose');
const messageSchema=new mongoose.Schema({conversation:{type:mongoose.Schema.Types.ObjectId,ref:'Conversation',required:true,index:true},sender:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},text:{type:String,required:true,trim:true,maxlength:4000},reactions:[{emoji:{type:String,required:true},users:[{type:mongoose.Schema.Types.ObjectId,ref:'User'}]}]},{timestamps:true});
module.exports=mongoose.model('Message',messageSchema);
