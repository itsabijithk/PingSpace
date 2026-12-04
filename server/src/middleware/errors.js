function notFound(req,res,next){res.status(404).json({message:'Route not found'});}
function errorHandler(err,req,res,next){const status=err.status||500;console.error('Request failed:',status,err.name||'Error',err.code||'');res.status(status).json({message:status===500?'Something went wrong':err.message||'Request could not be completed'});}
module.exports={notFound,errorHandler};
