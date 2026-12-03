import {defineConfig} from 'vite';
import tailwind from '@tailwindcss/vite';
import {HttpsProxyAgent} from 'https-proxy-agent';

const proxyUrl=process.env.HTTPS_PROXY??process.env.https_proxy;
const marketAgent=proxyUrl?new HttpsProxyAgent(proxyUrl):undefined;

export default defineConfig({plugins:[tailwind()],base:'./',worker:{format:'es'},
  server:{proxy:{
    '/api/hardhat':{target:'http://127.0.0.1:8545',changeOrigin:true,rewrite:()=>'/','timeout':10000},
    '/api/stables':{target:'https://stablecoins.llama.fi',agent:marketAgent,timeout:9000,changeOrigin:true,rewrite:()=>'/stablecoins?includePrices=true'},
    '/api/coins':{target:'https://coins.llama.fi',agent:marketAgent,timeout:9000,changeOrigin:true,rewrite:p=>p.replace(/^\/api\/coins/,'')},
  }},
  build:{rollupOptions:{output:{manualChunks(id){
    if(/node_modules\/(echarts|zrender)\//.test(id))return 'charts';
    if(id.includes('/node_modules/ethers/'))return 'chain';
  }}}},
});
