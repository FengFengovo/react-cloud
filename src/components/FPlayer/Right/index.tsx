import {MutedOutlined, SoundOutlined} from "@ant-design/icons";
import {Drawer, Slider} from "antd";
import classNames from "classnames";
import {memo, MutableRefObject, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {useAppSelector} from "@/store/hooks.ts";
import usePlayingMusic from "@/hooks/usePlayingMusic.ts";
import './index.scss';
interface PlayListItemProps {
    item: {
        id: number;
        name: string;
        ar: Array<{ name: string }>;
    };
    isActive: boolean;
}
interface PlayerRightProps {
    audioRef: MutableRefObject<HTMLAudioElement>;
}

// 抽离播放列表项组件并使用 memo
const PlayListItem = memo(({item, isActive}:PlayListItemProps) => (
    <div className={'bg-black rounded-lg w-97% m-auto my-3px'}>
        <div className="flex flex-col rounded-lg hover:bg-white/10 transition-all duration-200 p4 cursor-pointer">
      <span className={`
        ${isActive ? 'text-#ff3d89 drop-shadow-[0_0_10px_#ff3d89]' : 'text-white/60'}
        hover:text-white/80
        transition-all
      `}>
        {item.name}
      </span>
            <span className="text-white/50 text-12px">
        {item.ar[0].name}
      </span>
        </div>
    </div>
));

const PlayerRight = memo(({audioRef}:PlayerRightProps) => {
    const [volume, setVolume] = useState(100);
    const [openDrawer, setOpenDrawer] = useState(false);
    //记录静音前的音量，用于取消静音时恢复
    const lastVolumeRef = useRef(100);

    const playList = useAppSelector(state => state.playing.playList);
    const currentSongId = useAppSelector(state => state.playing.songInfo?.id);
    const { setCurrentId } = usePlayingMusic();

    //点击播放列表项直接切歌
    const handleSelectSong = useCallback((index: number) => {
        if (!playList?.length) return;
        setCurrentId(index, playList);
    }, [playList, setCurrentId]);

    // 缓存事件处理函数
    const handleVolumeChange = useCallback((value: number) => {
        if (audioRef.current) {
            audioRef.current.volume = value / 100;
            setVolume(value);
            if (value > 0) {
                lastVolumeRef.current = value;
                localStorage.setItem("volume", String(value / 100));
            }
        }
    }, [audioRef]);

    const changeMuted = useCallback(() => {
        const audio = audioRef.current;
        if (!audio) return;
        if (audio.volume > 0) {
            lastVolumeRef.current = volume > 0 ? volume : 100;
            audio.volume = 0;
            setVolume(0);
        } else {
            //恢复上一次的音量，而不是依赖可能不存在的 localStorage
            const restore = lastVolumeRef.current || 100;
            audio.volume = restore / 100;
            setVolume(restore);
        }
    }, [audioRef, volume]);

    const toggleDrawer = useCallback(() => {
        setOpenDrawer(prev => !prev);
    }, []);

    // 缓存播放列表渲染
    const playListContent = useMemo(() => (
        playList?.map((item, index) => (
            <div key={item.id} onClick={() => handleSelectSong(index)}>
                <PlayListItem
                    item={item}
                    isActive={currentSongId === item.id}
                />
            </div>
        ))
    ), [playList, currentSongId, handleSelectSong]);

    // 初始化音量：读取本地存储，并真正应用到 audio 元素
    useEffect(() => {
        const storedVolume = localStorage.getItem("volume");
        const volumeValue = storedVolume ? parseFloat(storedVolume) * 100 : 100;
        const safeVolume = Number.isFinite(volumeValue) ? volumeValue : 100;
        lastVolumeRef.current = safeVolume || 100;
        setVolume(safeVolume);
        if (audioRef.current) {
            audioRef.current.volume = safeVolume / 100;
        }
    }, [audioRef]);

    return (
        <div className={'flex w-120px items-center mr-50px'}>
            <Drawer
                className={'w-400px! h-600px! pos-fixed bottom-65px right-1px p-0! m-0!'}
                title="播放列表"
                onClose={toggleDrawer}
                open={openDrawer}
                destroyOnClose={false}
            >
                {playListContent}
            </Drawer>

            <i
                onClick={toggleDrawer}
                className={'iconfont text-16px mr-15px text-white hover:text-[#fa3d49] transition-all duration-300 cursor-pointer'}
            >
                &#xe600;
            </i>

            {/*
                静音图标切换的两个坑，都已实测，别凭直觉改。

                坑一：不能"换图标"，要"叠图标"。
                  两个图标虽然 .anticon 盒子都是 1em（20px），但内部绘制宽度差很多：
                    有声：喇叭 + 声波弧，合计 19.6px（几乎铺满）
                    静音：只有喇叭 + 斜杠，13px
                  直接三元替换会让布局重排，视觉上"跳一下"。
                  改成两个都挂载、绝对定位重叠，只切 opacity，占位恒定，
                  顺带得到一个 200ms 的 cross-fade。

                坑二：两个图标的"喇叭本体"不在同一位置（这才是真正看着歪的原因）。
                  把列像素分段后实测（单位 CSS px，相对 20px 容器左边）：
                    有声：喇叭主体 [1.20 .. 14.20] 中心 7.70，右边另有声波弧 [16.00 .. 20.70]
                    静音：喇叭主体 [4.50 .. 17.40] 中心 10.95
                  有声把喇叭往左推，是为了给右边的声波弧腾地方；静音的喇叭则居中。
                  两者几何中心相同（都是 10.95），但人眼认的是"喇叭"这个主体，
                  所以有声状态看起来明显偏左（差 10.95 - 7.70 = 3.25px）。

                  修正：把有声图标整体右移 3.25px，让它的喇叭主体落回静音的位置。
                  用 transform 而不是 left/margin，位移不参与布局计算，
                  容器占位依然是 20px，滑轨起点不受影响。
            */}
            <span className="relative w-20px h-20px mr-5px inline-block shrink-0">
                <MutedOutlined
                    onClick={changeMuted}
                    className={classNames(
                        '!absolute top-0 left-0 color-white text-20px cursor-pointer transition-opacity duration-200',
                        volume === 0 ? 'opacity-100 z-1' : 'opacity-0 z-0 pointer-events-none',
                    )}
                />
                <SoundOutlined
                    onClick={changeMuted}
                    className={classNames(
                        '!absolute top-0 left-0 color-white text-20px cursor-pointer transition-opacity duration-200',
                        // translate-x-3.25px：对齐喇叭主体，见上面"坑二"的测量数据
                        'translate-x-3.25px',
                        volume === 0 ? 'opacity-0 z-0 pointer-events-none' : 'opacity-100 z-1',
                    )}
                />
            </span>

            <Slider
                className={'w-100px volume-slider'}
                value={volume}
                onChange={handleVolumeChange}
            />
        </div>
    );
});

export default PlayerRight;