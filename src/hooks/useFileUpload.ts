import { useMutation } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { storage } from '@/config/firebase'

interface UploadFileInput {
  file: File
  path: string
}

export function useFileUpload() {
  return useMutation({
    mutationFn: async ({ file, path }: UploadFileInput) => {
      const fileRef = ref(storage, path)
      await uploadBytes(fileRef, file)
      return getDownloadURL(fileRef)
    },
  })
}
