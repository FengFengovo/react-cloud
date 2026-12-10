import {useEffect, useRef, useState} from "react";
import {checkQrStatusAPI, getQrImgAPI, getQrKeyAPI} from "@/apis/user.ts";
import {setCookie} from "@/hooks/useSetCookie.ts";
import {message} from "antd";
import {fetchUserInfo} from "@/store/modules/userStore.ts";
import {useAppDispatch,useAppSelector} from "@/store/hooks.ts";

const UseQR = () => {
    const {isLogin, userInfo} = useAppSelector(state => state.user);
    const [showQR, setShowQR] = useState(false);
    const [qrUrl, setQrUrl] = useState('')
    const dispatch = useAppDispatch();
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    //欢迎提示只在登录态变化时触发
    useEffect(() => {
        if (isLogin && userInfo) {
            message.success(`${userInfo?.nickname},欢迎回来!`)
        }
    }, [isLogin, userInfo])

    //二维码弹窗开关时，建立/销毁轮询
    useEffect(() => {
        //每次进入都先清理旧的 timer，避免轮询叠加
        const clearTimer = () => {
            if (timerRef.current) {
                clearInterval(timerRef.current)
                timerRef.current = null
            }
        }
        clearTimer()

        if (!showQR) return

        let cancelled = false

        const getQrImage = async () => {
            try {
                const res = await getQrKeyAPI()
                if (cancelled) return
                const key = res.data.unikey
                const qrRes = await getQrImgAPI(key)
                if (cancelled) return
                setQrUrl(qrRes.data.qrurl)

                timerRef.current = setInterval(async () => {
                    try {
                        const qrStatus = await checkQrStatusAPI(key)
                        if (cancelled) return
                        //800 二维码过期，801 待扫码，802 待确认，803 成功
                        if (qrStatus.code === 800) {
                            clearTimer()
                            message.warning('二维码已过期，请重新打开')
                            setShowQR(false)
                        } else if (qrStatus.code === 803) {
                            clearTimer()
                            setCookie(qrStatus.cookie)
                            setShowQR(false)
                            dispatch(fetchUserInfo())
                        }
                    } catch (e) {
                        console.error('查询扫码状态失败:', e)
                    }
                }, 1500)
            } catch (e) {
                console.error('获取二维码失败:', e)
            }
        }
        getQrImage()

        return () => {
            cancelled = true
            clearTimer()
        }
    }, [showQR, dispatch])

    return {
        showQR,
        setShowQR,
        qrUrl
    }
}
export default UseQR