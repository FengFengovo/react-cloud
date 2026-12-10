import {createAsyncThunk, createSlice} from "@reduxjs/toolkit";
import {loginStatusAPI} from "@/apis/user.ts";
import {getLikeListAPI} from "@/apis/song.ts";

const userStore = createSlice({
    name:'user',
    initialState:{
        isLogin:false,
        userInfo:null,
        //用户喜欢的歌曲 id 集合，全局缓存，避免每次切歌都拉取全量列表
        likeIds:[],
    },
    reducers:{
        changeLoginStatus(state, action){
            state.isLogin = action.payload;
        },
        setUserInfo(state, action){
            state.userInfo = action.payload;
        },
        setLikeIds(state, action){
            state.likeIds = action.payload ?? [];
        },
        //新增/移除单个喜欢 id，保持本地状态与操作同步
        toggleLikeId(state, action){
            const { id, liked } = action.payload;
            const idStr = String(id);
            if (liked) {
                if (!state.likeIds.includes(idStr)) state.likeIds.push(idStr);
            } else {
                state.likeIds = state.likeIds.filter(item => item !== idStr);
            }
        }
    }
})
export const {changeLoginStatus,setUserInfo,setLikeIds,toggleLikeId} = userStore.actions;

const fetchUserInfo =createAsyncThunk(
    'user/fetchUserInfo',
    async (_,{dispatch}) => {
        const res = await loginStatusAPI()
        if (res.data.profile!==null){
            dispatch(changeLoginStatus(true))
            dispatch(setUserInfo(res.data.profile))
            //登录后一次性拉取喜欢列表并缓存到 store
            try {
                const likeRes = await getLikeListAPI(String(res.data.profile.userId))
                dispatch(setLikeIds((likeRes?.ids ?? []).map(String)))
            } catch (e) {
                console.error('获取喜欢列表失败:', e)
            }
        }else{
            //未登录时清空登录态与喜欢缓存
            dispatch(changeLoginStatus(false))
            dispatch(setUserInfo(null))
            dispatch(setLikeIds([]))
        }
    }
)
export {fetchUserInfo}

const userReducer = userStore.reducer
export default userReducer;