package __PACKAGE__.demo.service;

import __PACKAGE__.common.domain.PageResult;
import __PACKAGE__.common.exception.BusinessException;
import __PACKAGE__.demo.api.DemoError;
import __PACKAGE__.demo.api.dto.DemoQuery;
import __PACKAGE__.demo.api.dto.DemoSaveDTO;
import __PACKAGE__.demo.api.vo.DemoVO;
import __PACKAGE__.demo.domain.Demo;
import __PACKAGE__.demo.mapper.DemoMapper;
import __PACKAGE__.framework.cache.CacheKeys;
import __PACKAGE__.framework.cache.CacheService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/**
 * demo 应用服务：编排、事务边界、幂等/权限判定都在这一层（R6）。
 *
 * <p>事务方法不放进循环、不做远程调用（R7）；Controller 只做绑定与调用。
 */
@Service
public class DemoService {

    private static final Logger log = LoggerFactory.getLogger(DemoService.class);
    private static final Duration DETAIL_CACHE_TTL = Duration.ofMinutes(5);

    private final DemoMapper demoMapper;
    private final CacheService cacheService;

    public DemoService(DemoMapper demoMapper, CacheService cacheService) {
        this.demoMapper = demoMapper;
        this.cacheService = cacheService;
    }

    public PageResult<DemoVO> page(DemoQuery query) {
        query.normalize();
        String keyword = query.getKeyword() == null ? "" : query.getKeyword().trim();
        long total = demoMapper.countPage(keyword);
        if (total == 0) {
            return PageResult.empty(query.getPage(), query.getSize());
        }
        List<DemoVO> records = demoMapper.selectPage(keyword, query.getOffset(), query.getSize())
                .stream()
                .map(DemoService::toVO)
                .toList();
        return PageResult.of(records, total, query.getPage(), query.getSize());
    }

    public DemoVO get(Long id) {
        DemoVO cached = cacheService.get(CacheKeys.demo(id), DemoVO.class);
        if (cached != null) {
            return cached;
        }
        Demo demo = demoMapper.selectActiveById(id);
        if (demo == null) {
            throw new BusinessException(DemoError.DEMO_NOT_FOUND);
        }
        DemoVO vo = toVO(demo);
        cacheService.set(CacheKeys.demo(id), vo, DETAIL_CACHE_TTL);
        return vo;
    }

    @Transactional(rollbackFor = Exception.class)
    public DemoVO create(DemoSaveDTO dto) {
        String name = dto.name().trim();
        if (demoMapper.countActiveByName(name) > 0) {
            throw new BusinessException(DemoError.DEMO_NAME_DUPLICATED);
        }
        LocalDateTime now = LocalDateTime.now();
        Demo demo = new Demo();
        demo.setName(name);
        demo.setDescription(dto.description());
        demo.setStatus(1);
        demo.setDeleted(0L);
        demo.setVersion(0);
        demo.setCreateTime(now);
        demo.setUpdateTime(now);
        if (demoMapper.insert(demo) != 1 || demo.getId() == null) {
            throw new BusinessException(DemoError.DEMO_CREATE_FAILED);
        }
        log.info("创建 demo id={} name={}", demo.getId(), demo.getName());
        return toVO(demo);
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(Long id) {
        if (demoMapper.softDelete(id) == 0) {
            throw new BusinessException(DemoError.DEMO_NOT_FOUND);
        }
        cacheService.delete(CacheKeys.demo(id));
        log.info("逻辑删除 demo id={}", id);
    }

    private static DemoVO toVO(Demo demo) {
        return new DemoVO(demo.getId(), demo.getName(), demo.getDescription(),
                demo.getStatus(), demo.getCreateTime(), demo.getUpdateTime());
    }
}
