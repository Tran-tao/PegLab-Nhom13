import {readFile,writeFile} from 'node:fs/promises';
import solc from 'solc';
const filename='PegLedgerPrecise.sol';
const content=await readFile(new URL('../contracts/'+filename,import.meta.url),'utf8');
const input={language:'Solidity',sources:{[filename]:{content}}, settings:{optimizer:{enabled:true,runs:200},
  outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const output=JSON.parse(solc.compile(JSON.stringify(input)));
const errors=output.errors?.filter(e=>e.severity==='error')??[];
if(errors.length)throw Error(errors.map(e=>e.formattedMessage).join('\n'));
const c=output.contracts[filename].PegLedgerPrecise;
await writeFile(new URL('../../src/peg-artifact.json',import.meta.url),JSON.stringify({abi:c.abi,bytecode:'0x'+c.evm.bytecode.object}));
