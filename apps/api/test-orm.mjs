import { postgres } from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import contractJson from './src/prisma/contract.json' with { type: 'json' };
import type { Contract } from './src/prisma/contract.d.js';

const contract = contractFromJson<Contract>(contractJson);
console.log('Models:', Object.keys(contract.orm));
console.log('User model methods:', Object.keys(contract.orm.User || {}));