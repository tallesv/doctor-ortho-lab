import { branchesHandlers } from './branches'
import { serviceOrdersHandlers } from './serviceOrders'

export const handlers = [...branchesHandlers, ...serviceOrdersHandlers]
