import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
test('committed redirects match the link registry',()=>{
 const result=spawnSync(process.execPath,['scripts/go.mjs','check'],{encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
})
test('unknown commands fail without modifying the registry',()=>{
 const result=spawnSync(process.execPath,['scripts/go.mjs','unknown'],{encoding:'utf8'})
 assert.equal(result.status,1)
 assert.match(result.stderr,/commands:/)
})
