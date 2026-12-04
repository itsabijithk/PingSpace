const mongoose=require('mongoose');
const conversationSchema=new mongoose.Schema({participants:[{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true}],isGroup:{type:Boolean,default:false},name:{type:String,trim:true,maxlength:60},createdBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},lastMessage:{type:mongoose.Schema.Types.ObjectId,ref:'Message'},clearedFor:[{user:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},clearedAt:{type:Date,required:true}}]},{timestamps:true});
conversationSchema.index({participants:1,updatedAt:-1});
module.exports=mongoose.model('Conversation',conversationSchema);
