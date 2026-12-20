/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { Button, message } from 'antd';
import { AchievementCard, AchievementCardProps } from 'components/AchievementCard';
import { IconButton } from 'components/IconButton';
import ShareAltOutlined from '@ant-design/icons/ShareAltOutlined';
import FormOutlined from '@ant-design/icons/FormOutlined';
import MinusCircleTwoTone from '@ant-design/icons/MinusCircleTwoTone';
import PlusCircleTwoTone from '@ant-design/icons/PlusCircleTwoTone';
import CloseOutlined from '@ant-design/icons/CloseOutlined';
import { FONT_FAMILY_BOLD, FONT_FAMILY, ISMOBILE } from 'const';
import React, { FC, useCallback, useMemo, useState } from 'react';
import { DataItem, StarCacheType, GachaCacheType, DayCacheType } from 'types';
import { achievements as achievementsFunc } from './achievements';
import { renderToCanvas } from './renderToCanvas';
import { useCacheMemo } from 'context/CacheContext';
import { FriendLinks } from 'components/FriendLinks';
import renderPngTip from 'utils/renderPngTip';
import downloadCanvas from 'utils/downloadCanvas';
import parseToDate from 'utils/parseToDate';
import { useGlobalContext } from 'context/GlobalContext';

type AchievementsProps = {};

const iconCss = css`
  position: absolute;
  left: 0;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 24px;
  padding: 10px;
`;
const WrappedAchievementCard: FC<{
  isEditMode: boolean;
  visible: boolean;
  item: AchievementCardProps & {
    visible: boolean;
  };
}> = function ({ isEditMode, item, visible }) {
  const [isVisible, setVisible] = useState(visible);
  const handleHide = useCallback(() => {
    setVisible(!isVisible);
    item.visible = !isVisible;
  }, [isVisible]);
  return (
    <div style={{ opacity: isVisible ? 1 : 0.5, position: 'relative' }}>
      <AchievementCard {...item}>
        {isEditMode &&
          (isVisible ? (
            <MinusCircleTwoTone twoToneColor='#ee675c' css={iconCss} onClick={handleHide} />
          ) : (
            <PlusCircleTwoTone twoToneColor='#5bb974' css={iconCss} onClick={handleHide} />
          ))}
      </AchievementCard>
    </div>
  );
};
export const Achievements: FC<AchievementsProps> = function () {
  const { parsedData } = useGlobalContext();
  const allAchievements = useCacheMemo(
    () => {
      // 将数据分散到表里面，做一个缓存处理，方便对数据进行筛选
      const starCache = (): StarCacheType => ({
        3: Object.create(null),
        4: Object.create(null),
        5: Object.create(null),
      });
      const character = starCache();
      const weapon = starCache();
      const all = starCache();
      const day: DayCacheType = Object.create(null);
      const gacha: GachaCacheType = {
        10: [],
        1: [],
      };
      const { all: allData, ...pools } = parsedData;
      const addByStar = (cache: StarCacheType, item: DataItem) => {
        if (item.rarity === null || !cache[item.rarity]) return;
        const entries = cache[item.rarity];
        entries[item.name] ??= { data: [] };
        entries[item.name].data.push(item);
      };
      const walk = (item: DataItem) => {
        const currentDay = item.time.slice(0, 10);
        day[currentDay] ??= { data: [] };
        day[currentDay].data.push(item);
        addByStar(all, item);
        if (item.type === 'character') addByStar(character, item);
        if (item.type === 'weapon') addByStar(weapon, item);
      };
      for (let i = 0, len = allData.length; i < len; ) {
        const current = allData[i];
        // 仅在同池、同一时间的记录足够十条时归为十连。
        const tenth = allData[i + 9];
        if (tenth?.date === current.date && tenth.poolType === current.poolType) {
          const temp = allData.slice(i, i + 10);
          temp.forEach(walk);
          gacha[10].push({
            data: temp,
          });
          i = i + 10;
        } else {
          walk(current);
          gacha[1].push(current);
          i++;
        }
      }
      const info = {
        all,
        character,
        weapon,
        data: allData,
        gacha,
        day,
        pools,
      };
      if (import.meta.env.DEV) console.log(info);
      const isDate = (str: string) => parseToDate(str).toString() !== 'Invalid Date';
      const result = achievementsFunc
        .map((func) => func(info))
        .reduce((acc: Array<any>, cur: any) => {
          if (Array.isArray(cur)) return acc.concat(cur);
          if (typeof cur === 'object') acc.push(cur);
          return acc;
        }, []);
      result.forEach((data) => {
        const achievedTime = data.achievedTime;
        if (achievedTime && isDate(achievedTime)) {
          data.achievedTime = achievedTime.slice(0, 10).replace(/-/g, '/');
        }
        data.visible = true;
      });
      return result;
    },
    [],
    'achievements',
  );
  const [achievements, setAchievements] = useState(allAchievements);
  const [isEditMode, setEditMode] = useState(false);
  const handleRenderPng = useCallback(() => {
    const data = achievements.filter((item) => item.visible !== false);
    renderPngTip((resolve, reject) => {
      renderToCanvas(data, (canvas, ctx) => {
        downloadCanvas(canvas, 'achievements.png', resolve);
      });
    });
  }, [achievements]);
  const handleEdit = useCallback(() => {
    setEditMode(!isEditMode);
    if (!isEditMode) {
      message.info('进入编辑模式，可以设置单个成就是否展示');
      setAchievements(allAchievements);
    } else setAchievements(allAchievements.filter((item) => item.visible));
  }, [isEditMode]);
  return (
    <div
      css={css`
        overflow: auto;
        background: #f0eae2;
        font-family: ${FONT_FAMILY_BOLD}, ${FONT_FAMILY};
      `}
    >
      {!ISMOBILE && (
        <div
          css={css`
            position: fixed;
            right: 8%;
            z-index: 999;
            top: 64px;
          `}
        >
          <IconButton
            placement='right'
            tip='生成图片'
            icon={<ShareAltOutlined />}
            onClick={handleRenderPng}
          />
          <br />
          <IconButton
            placement='right'
            tip={isEditMode ? '退出编辑' : '编辑成就'}
            icon={isEditMode ? <CloseOutlined /> : <FormOutlined />}
            onClick={handleEdit}
          />
        </div>
      )}
      {achievements.map((props) => (
        <WrappedAchievementCard
          key={props.title}
          item={props}
          visible={props.visible}
          isEditMode={isEditMode}
        />
      ))}
      <Button
        type='primary'
        css={css`
          display: block;
          margin: 10px auto;
        `}
        onClick={handleRenderPng}
      >
        生成图片
      </Button>
      <FriendLinks mode='bottom' />
    </div>
  );
};
