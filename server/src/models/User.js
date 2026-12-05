const mongoose=require('mongoose');
const userSchema=new mongoose.Schema({name:{type:String,required:true,trim:true,minlength:2,maxlength:40},email:{type:String,required:true,unique:true,lowercase:true,trim:true},phone:{type:String,unique:true,sparse:true,trim:true,match:/^\+[1-9]\d{7,14}$/},password:{type:String,required:true,select:false},avatar:{type:String,default:''},bio:{type:String,default:'Hey there! I am using PingSpace.',maxlength:160},blockedUsers:[{type:mongoose.Schema.Types.ObjectId,ref:'User'}]},{timestamps:true});
userSchema.set('toJSON',{transform:(doc,ret)=>{delete ret.password;delete ret.__v;return ret;}});
module.exports=mongoose.model('User',userSchema);
