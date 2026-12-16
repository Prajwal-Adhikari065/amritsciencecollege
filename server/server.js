const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '.env') })

const app = require('./src/app.js')

const port = Number(process.env.PORT) || 3000

app.listen(port, () => {
  console.log(`server is running on port ${port}`);
})