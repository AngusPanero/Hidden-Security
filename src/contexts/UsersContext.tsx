import axios from "axios";
import { createContext, useContext, useState, type ReactNode } from "react";

interface DeleteUserResult {
    ok: boolean
    message: string
}

interface UserContextType {
    getUsers: () => void;
    deleteUser: (uid: string, pin: string) => Promise<DeleteUserResult>;
    users: any
}

const UserContext = createContext<UserContextType | null>(null)

interface ProviderProps {
  children: ReactNode;
}

export const UsersProvider = ({ children }: ProviderProps) => {
    // Como no uso error y loading, pongo así sin la primera posición asi no da error .tsx pero uso [1], para que tome el valor que le doy por defecto
    const setError = useState<boolean>(false)[1];
    const setLoading = useState<boolean>(false)[1];
    const [ users, setUsers ] = useState<any>("")

    const getUsers = async () => {
        try {
            setError(false)
            setLoading(true)

            const response = await axios.get(`${import.meta.env.VITE_API_URL}/admin/users`, { withCredentials: true })
            if(response.status === 200){
                setUsers(response.data)
            }

        } catch (error: any) {
            setError(true)
            console.error("Error al conseguir listado de usuarios! 🔴", error?.response?.status ?? error?.code)
        } finally{
            setLoading(false)
        }
        
    }

    // Elimina la cuenta de Firebase. El backend valida admin + clave de firma:
    // acá solo se manda el pedido y se muestra lo que responde.
    const deleteUser = async (uid: string, pin: string): Promise<DeleteUserResult> => {
        try {
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL}/admin/users/${encodeURIComponent(uid)}/delete`,
                { pin },
                { withCredentials: true, timeout: 15000 }
            )
            setUsers((prev: any) => Array.isArray(prev) ? prev.filter((u: any) => u.uid !== uid) : prev)
            return { ok: true, message: response.data?.message ?? "Cuenta eliminada 🟢" }

        } catch (error: any) {
            // Nunca loguear el error entero de axios: error.config.data trae la clave de firma
            console.error("Error al eliminar usuario! 🔴", error?.response?.status ?? error?.code)

            // Sin respuesta no se sabe si llegó a borrarse: se recarga la lista real
            if (!error?.response) {
                getUsers()
                return { ok: false, message: "El servidor no respondió. Revisá en la lista si la cuenta sigue antes de reintentar." }
            }
            return { ok: false, message: error.response.data?.message ?? "No se pudo eliminar la cuenta 🔴" }
        }
    }

    return(
        <UserContext.Provider value={{ users, getUsers, deleteUser }}>
            { children }
        </UserContext.Provider>
    )
}

export const UseUsers = () => {
  const context = useContext(UserContext);

  if (!context) {
    throw new Error("UseUsers debe ser usado dentro de un UsersProvider");
  }
  return context; 
};