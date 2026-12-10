import FSongList from "@/components/FSongList";
import useGetList from "@/components/FSongList/useGetList.ts";
import {useAppSelector} from "@/store/hooks";
import {RootState} from "@/store";
const  Recently  =()=>{
    const userInfo = useAppSelector((state: RootState) => state.user.userInfo);
    const {playList,isLoading} = useGetList();
    return(
        <div className={'h-full flex flex-col overflow-hidden'}>
            {/* 头部固定 */}
            <div className={'w-90% m-auto my-30px shrink-0'}>
                <div className={'flex'}>
                    <i className={'iconfont text-120px text-[#fa3d49]'}>&#xe681;</i>
                    <div className={'text-white text-1.5em flex ml-20px items-center'}>
                        <span>为您保存近期播放的300首歌曲</span>
                    </div>
                </div>
            </div>
            {/* 列表区占满剩余高度，自己滚动 */}
            <div className={'flex-1 min-h-0'}>
                {userInfo ?<FSongList playList={playList} isLoading={isLoading}/>:
                    <div className={'text-white text-center text-20px'}>请在登录后查看</div>
                }
            </div>
        </div>
    )
}
export default Recently