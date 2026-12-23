import { useSyncExternalStore } from 'react'
import { getCloudStatus, subscribeCloud } from '../services/cloud.js'

/** Status akun dan sinkron: user, state (idle, checking, pending, saving, saved, error, conflict), lastSync. */
export const useCloud = () => useSyncExternalStore(subscribeCloud, getCloudStatus, getCloudStatus)
