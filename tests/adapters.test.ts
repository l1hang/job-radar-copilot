import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/constants/defaults';
import { buildJobPosting, decodeBossSalary, detectJobSource } from '../src/core/adapters';
import { getSiteProfile } from '../src/core/siteConfig';
import { buildBackupPayload, parseBackupPayload } from '../src/core/storage';

describe('平台识别与跨浏览器 JSON 备份安全校验', () => {
  it('正确识别 Boss直聘 / 猎聘 / 拉勾与未知站点', () => {
    expect(detectJobSource('https://www.zhipin.com/web/geek/job?query=AI')).toBe('boss');
    expect(detectJobSource('https://www.liepin.com/job/123456.shtml')).toBe('liepin');
    expect(detectJobSource('https://www.lagou.com/wn/jobs/123.html')).toBe('lagou');
    expect(detectJobSource('https://github.com/l1hang')).toBeNull();
  });

  it('相同岗位生成稳定去重 ID', () => {
    const j1 = buildJobPosting({
      source: 'boss',
      url: 'https://www.zhipin.com/job_detail/abc.html?ka=1',
      title: '高级前端',
      salary: '25-35K',
      city: '成都',
      company: '示例科技',
      jdText: '负责 Vue3 架构研发工作。',
    });
    const j2 = buildJobPosting({
      source: 'boss',
      url: 'https://www.zhipin.com/job_detail/abc.html?ka=2',
      title: '高级前端',
      salary: '25-35K',
      city: '成都',
      company: '示例科技',
      jdText: '负责 Vue3 架构研发工作。',
    });
    expect(j1.id).toBe(j2.id);
  });

  it('默认导出的 JSON 备份自动剥离 API Key，且可正常解析还原', () => {
    const withKey = {
      ...DEFAULT_SETTINGS,
      llm: { ...DEFAULT_SETTINGS.llm, apiKey: 'sk-secret-demo-key' },
    };
    const backup = buildBackupPayload(withKey, [], false);
    expect(backup.includesApiKey).toBe(false);
    expect(backup.settings.llm.apiKey).toBe('');

    const parsed = parseBackupPayload(JSON.stringify(backup));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.funnel).toEqual([]);
  });

  it('准确解码 Boss直聘 PUA 私有字区薪资数字（U+E031~U+E03A -> 0~9）', () => {
    // 16-24K·14薪 对应的 Boss直聘 PUA 码点
    const encoded = '\uE032\uE037-\uE033\uE035K·\uE032\uE035薪';
    expect(decodeBossSalary(encoded)).toBe('16-24K·14薪');
    expect(decodeBossSalary('25-40K·15薪')).toBe('25-40K·15薪');
  });

  it('各招聘平台拥有独立的模式配置（Boss直聘 vs 猎聘交互模式区分）', () => {
    const boss = getSiteProfile('boss');
    const liepin = getSiteProfile('liepin');
    expect(boss.modeName).toBe('Boss直聘模式');
    expect(boss.opensDetailInNewTab).toBe(false);
    expect(boss.greetButtonLabel).toBe('立即沟通');

    expect(liepin.modeName).toBe('猎聘模式');
    expect(liepin.opensDetailInNewTab).toBe(true);
    expect(liepin.greetButtonLabel).toBe('聊一聊');
    expect(liepin.continueButtonLabel).toBe('继续聊');
  });
});
