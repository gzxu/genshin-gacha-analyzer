/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { FC, useCallback } from 'react';
import { Button, message, Modal, Tooltip } from 'antd';
import RollbackOutlined from '@ant-design/icons/RollbackOutlined';
import DownloadOutlined from '@ant-design/icons/DownloadOutlined';
import downloadExcel from 'utils/downloadExcel';
import { useGlobalContext } from 'context/GlobalContext';
import { ClearDataButton } from './ClearDataButton';

const wrapperStyle = css`
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

export const DataActions: FC = function () {
  const { isVertical, returnHome, parsedData, busy } = useGlobalContext();
  const handleExport = useCallback(() => {
    Modal.confirm({
      title: '是否导出为 Excel 文件？',
      content: [
        <p key='format'>
          在导入源文件仍然存在的情况请直接使用源文件。导出的 Excel
          文件由抽卡记录数据重新生成，可能和导入源文件不同(比如不包含额外信息、角色活动祈愿-2
          合并到角色活动祈愿)。
        </p>,
        <p key='mobile'>部分手机浏览器可能不支持导出。</p>,
      ],
      async onOk() {
        try {
          await downloadExcel(parsedData);
          message.success('导出成功');
        } catch (error) {
          message.error('Excel 导出失败，请保留原文件并重试。');
          console.error(error);
        }
      },
    });
  }, [parsedData]);

  return (
    <div
      css={wrapperStyle}
      style={{
        margin: isVertical ? '16px auto 8px' : '24px auto 16px',
      }}
    >
      <Button disabled={busy} onClick={returnHome} icon={<RollbackOutlined />}>
        更新数据
      </Button>
      <Tooltip title='导出为 Excel 文件'>
        <Button aria-label='导出为 Excel 文件' icon={<DownloadOutlined />} onClick={handleExport} />
      </Tooltip>
      <ClearDataButton />
    </div>
  );
};
